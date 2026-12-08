import logging
import os
import signal
import time
from pathlib import Path

from screen_agent import config as config_store
from screen_agent import pipelines
from screen_agent.backoff import Backoff
from screen_agent.bindings import Gio, GLib, Soup
from screen_agent.capture import ScreenCapture, init
from screen_agent.desktop import DesktopWatch
from screen_agent.pacing import Heartbeat
from screen_agent.pauses import RESUME_DELAY_SECONDS, Pauses
from screen_agent.protocol import CaptureOrder, Frame, ProtocolError, hello_message, parse_server_message, source_url

log = logging.getLogger("screen_agent")

UNAUTHORIZED_CLOSE = 4401
MALFORMED_CLOSE = 4400
REJECTED_STATUSES = (401, 403)
EXIT_UNAUTHORIZED = 2

USER_AGENT = "smart-lighting-screen-agent"
KEEPALIVE_SECONDS = 15
PONG_TIMEOUT_SECONDS = 20

CAPTURE_RETRY_DELAYS = (2, 5, 10)
HEARTBEAT_CHECK_MS = 250

SHUTDOWN_GRACE_MS = 1000


class Agent:
    def __init__(
        self,
        settings: config_store.AgentConfig,
        path: Path,
        backend: str,
        loop: GLib.MainLoop,
        synthetic: pipelines.SourceSpec | None = None,
    ) -> None:
        self.settings = settings
        self.path = path
        self.backend = backend
        self.loop = loop
        self.synthetic = synthetic
        self.url = source_url(settings.server, settings.name)
        self.session = Soup.Session(user_agent=USER_AGENT)
        self.connection: Soup.WebsocketConnection | None = None
        self.cancellable: Gio.Cancellable | None = None
        self.backoff = Backoff()
        self.opened_at: float | None = None
        self.hello_sent = False
        self.screen: tuple[int, int] | None = None
        self.order: CaptureOrder | None = None
        self.capture: ScreenCapture | None = None
        self.capture_failures = 0
        self.capture_timer: int | None = None
        self.reconnect: int | None = None
        self.heartbeat = Heartbeat()
        self.heartbeat_timer: int | None = None
        self.latest: Frame | None = None
        self.pauses = Pauses()
        self.desktop = DesktopWatch(self.lock_changed, self.sleep_changed)
        self.stopping = False
        self.exit_status = 0

    def start(self) -> None:
        self.desktop.start()
        self.connect()

    def connect(self) -> bool:
        self.reconnect = None
        if self.stopping:
            return False
        message = Soup.Message.new("GET", self.url)
        if message is None:
            log.error("the server address %s is not valid, pair the agent again", self.settings.server)
            self.quit(EXIT_UNAUTHORIZED)
            return False
        message.get_request_headers().append("Authorization", f"Bearer {self.settings.token}")
        self.cancellable = Gio.Cancellable()
        log.info("connecting to %s", self.url)
        self.session.websocket_connect_async(
            message, None, None, GLib.PRIORITY_DEFAULT, self.cancellable, self.connected, message
        )
        return False

    def connected(self, session: Soup.Session, result: Gio.AsyncResult, message: Soup.Message) -> None:
        self.cancellable = None
        try:
            connection = session.websocket_connect_finish(result)
        except GLib.Error as error:
            if self.stopping:
                return
            status = int(message.get_status())
            if status in REJECTED_STATUSES:
                log.error("the server rejected the token (HTTP %s), pair the agent again", status)
                self.quit(EXIT_UNAUTHORIZED)
                return
            reason = f"HTTP {status}" if status else error.message
            self.schedule_reconnect(None, f"cannot connect: {reason}")
            return
        if self.stopping:
            connection.close(Soup.WebsocketCloseCode.GOING_AWAY, None)
            return
        self.connection = connection
        self.opened_at = time.monotonic()
        self.hello_sent = False
        connection.set_keepalive_interval(KEEPALIVE_SECONDS)
        connection.set_keepalive_pong_timeout(PONG_TIMEOUT_SECONDS)
        connection.connect("message", self.received)
        connection.connect("closed", self.closed)
        log.info("connected")
        self.send_hello()

    def is_open(self) -> bool:
        return self.connection is not None and self.connection.get_state() == Soup.WebsocketState.OPEN

    def received(self, connection: Soup.WebsocketConnection, kind: int, data: GLib.Bytes) -> None:
        if connection is not self.connection or kind != Soup.WebsocketDataType.TEXT:
            return
        text = bytes(data.get_data() or b"").decode("utf-8", "replace")
        try:
            order = parse_server_message(text)
        except ProtocolError as error:
            log.warning("ignored a message from the server: %s", error)
            return
        if order is not None:
            self.apply(order)

    def apply(self, order: CaptureOrder) -> None:
        if not order.on:
            if self.order is not None or self.capture is not None:
                log.info("capture off")
            self.order = None
            self.stop_capture()
            return
        previous, self.order = self.order, order
        if self.capture is not None:
            if previous != order:
                log.info("capture changed: width %s at %s fps", order.width, order.fps)
                self.capture.configure(order.width, order.fps)
            return
        if previous == order and self.capture_timer is not None:
            return
        log.info("capture on: width %s at %s fps", order.width, order.fps)
        self.capture_failures = 0
        self.cancel_capture_timer()
        if self.pauses.paused:
            log.info("capture waits: %s", self.pauses.reason())
            return
        self.start_capture()

    def start_capture(self) -> bool:
        self.capture_timer = None
        if self.order is None or self.stopping or self.capture is not None or self.pauses.paused:
            return False
        self.capture = ScreenCapture(
            self.backend,
            self.settings.restore_token,
            self.frame,
            self.screen_size,
            self.restore_token_changed,
            self.capture_ended,
            self.synthetic,
        )
        self.heartbeat.reset()
        self.heartbeat_timer = GLib.timeout_add(HEARTBEAT_CHECK_MS, self.beat)
        self.capture.start(self.order.width, self.order.fps)
        return False

    def schedule_capture(self, delay: int) -> None:
        self.cancel_capture_timer()
        self.capture_timer = GLib.timeout_add_seconds(delay, self.start_capture)

    def cancel_capture_timer(self) -> None:
        if self.capture_timer is not None:
            GLib.source_remove(self.capture_timer)
            self.capture_timer = None

    def stop_capture(self) -> None:
        self.cancel_capture_timer()
        self.release_capture()

    def release_capture(self) -> None:
        if self.heartbeat_timer is not None:
            GLib.source_remove(self.heartbeat_timer)
            self.heartbeat_timer = None
        self.latest = None
        capture, self.capture = self.capture, None
        if capture is not None:
            capture.stop()

    def capture_ended(self, reason: str, retry: bool) -> None:
        self.release_capture()
        log.warning("capture stopped: %s", reason)
        if self.order is None or self.stopping or self.pauses.paused:
            return
        if not retry:
            log.info("waiting for the next capture order")
            return
        if self.capture_failures >= len(CAPTURE_RETRY_DELAYS):
            log.error("capture failed %s times in a row, waiting for the next capture order", self.capture_failures)
            return
        delay = CAPTURE_RETRY_DELAYS[self.capture_failures]
        self.capture_failures += 1
        log.info("restarting the capture in %s s", delay)
        self.schedule_capture(delay)

    def frame(self, frame: Frame) -> None:
        self.latest = frame
        self.capture_failures = 0
        self.send_frame(frame)

    def send_frame(self, frame: Frame) -> None:
        if self.order is None or not self.is_open():
            return
        self.connection.send_binary(frame.payload())
        self.heartbeat.sent(time.monotonic())

    def beat(self) -> bool:
        if self.latest is not None and self.heartbeat.due(time.monotonic()):
            self.send_frame(self.latest)
        return GLib.SOURCE_CONTINUE

    def screen_size(self, width: int, height: int) -> None:
        if self.screen != (width, height):
            log.info("screen is %sx%s", width, height)
        self.screen = (width, height)
        self.send_hello()

    def send_hello(self) -> None:
        if self.hello_sent or self.screen is None or not self.is_open():
            return
        self.connection.send_text(hello_message(*self.screen))
        self.hello_sent = True

    def restore_token_changed(self, restore_token: str | None) -> None:
        try:
            current = config_store.load(self.path)
        except config_store.ConfigError:
            current = self.settings
        self.settings = self.settings.with_restore_token(restore_token)
        try:
            config_store.save(self.path, current.with_restore_token(restore_token))
        except OSError as error:
            log.warning("cannot save the screen selection: %s", error)
            return
        log.info("saved the screen selection" if restore_token else "the desktop did not keep the screen selection")

    def lock_changed(self, locked: bool) -> None:
        self.pause_changed(self.pauses.lock_changed(locked))

    def sleep_changed(self, sleeping: bool) -> None:
        self.pause_changed(self.pauses.sleep_changed(sleeping))

    def pause_changed(self, changed: bool) -> None:
        if not changed or self.stopping:
            return
        if self.pauses.paused:
            log.info("capture paused: %s", self.pauses.reason())
            self.stop_capture()
            return
        log.info("screen is back")
        if self.order is not None:
            log.info("resuming the capture in %s s", RESUME_DELAY_SECONDS)
            self.capture_failures = 0
            self.schedule_capture(RESUME_DELAY_SECONDS)

    def closed(self, connection: Soup.WebsocketConnection) -> None:
        if connection is not self.connection:
            return
        code = connection.get_close_code()
        opened_at, self.opened_at = self.opened_at, None
        self.connection = None
        self.order = None
        self.stop_capture()
        if self.stopping:
            self.loop.quit()
            return
        if code == UNAUTHORIZED_CLOSE:
            log.error("the server rejected the token (close code %s), pair the agent again", code)
            self.quit(EXIT_UNAUTHORIZED)
            return
        if code == MALFORMED_CLOSE:
            log.error("the server rejected a frame as malformed (close code %s)", code)
        open_seconds = time.monotonic() - opened_at if opened_at is not None else None
        self.schedule_reconnect(open_seconds, f"disconnected (close code {code or 'none'})")

    def schedule_reconnect(self, open_seconds: float | None, reason: str) -> None:
        delay = self.backoff.connection_ended(open_seconds)
        log.info("%s, reconnecting in %s s", reason, delay)
        self.reconnect = GLib.timeout_add_seconds(delay, self.connect)

    def quit(self, status: int) -> None:
        self.exit_status = status
        self.shutdown()

    def shutdown(self) -> bool:
        if self.stopping:
            return GLib.SOURCE_CONTINUE
        self.stopping = True
        self.order = None
        self.stop_capture()
        self.desktop.stop()
        if self.reconnect is not None:
            GLib.source_remove(self.reconnect)
            self.reconnect = None
        if self.cancellable is not None:
            self.cancellable.cancel()
        if self.is_open():
            self.connection.close(Soup.WebsocketCloseCode.GOING_AWAY, None)
            GLib.timeout_add(SHUTDOWN_GRACE_MS, self.loop.quit)
        else:
            self.loop.quit()
        return GLib.SOURCE_CONTINUE


def run(path: Path, synthetic: pipelines.SourceSpec | None = None) -> int:
    try:
        settings = config_store.load(path)
    except config_store.ConfigError as error:
        log.error("%s", error)
        return EXIT_UNAUTHORIZED
    init()
    backend = pipelines.SYNTHETIC if synthetic is not None else pipelines.choose_backend(os.environ)
    loop = GLib.MainLoop()
    agent = Agent(settings, path, backend, loop, synthetic)
    for number in (signal.SIGINT, signal.SIGTERM):
        GLib.unix_signal_add(GLib.PRIORITY_HIGH, number, agent.shutdown)
    log.info("screen agent started, capture through %s", backend)
    agent.start()
    loop.run()
    log.info("screen agent stopped")
    return agent.exit_status
