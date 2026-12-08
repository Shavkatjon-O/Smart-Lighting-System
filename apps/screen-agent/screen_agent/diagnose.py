import logging
import os
import time
from pathlib import Path

from screen_agent import config as config_store
from screen_agent import pipelines
from screen_agent.bindings import GLib
from screen_agent.capture import ScreenCapture, init
from screen_agent.pacing import RateMeter
from screen_agent.protocol import Frame, average_color, hex_color

log = logging.getLogger("screen_agent")

PICKER_WAIT_SECONDS = 120

STATIC_RATE = 2.0


class Probe:
    def __init__(self, seconds: float, path: Path, loop: GLib.MainLoop) -> None:
        self.seconds = seconds
        self.path = path
        self.loop = loop
        self.meter = RateMeter()
        self.last: Frame | None = None
        self.screen: tuple[int, int] | None = None
        self.failure: str | None = None
        self.cpu_start: float | None = None
        self.cpu_end: float | None = None
        self.wall_start: float | None = None
        self.wall_end: float | None = None
        self.timer: int | None = None

    def frame(self, frame: Frame) -> None:
        now = time.monotonic()
        if self.wall_start is None:
            self.wall_start = now
            self.cpu_start = process_seconds()
            self.timer = GLib.timeout_add(int(self.seconds * 1000), self.finish)
        self.meter.tick(now)
        self.last = frame

    def size(self, width: int, height: int) -> None:
        self.screen = (width, height)

    def restore_token(self, restore_token: str | None) -> None:
        try:
            current = config_store.load(self.path)
        except config_store.ConfigError:
            return
        try:
            config_store.save(self.path, current.with_restore_token(restore_token))
        except OSError as error:
            log.warning("cannot save the screen selection: %s", error)

    def ended(self, reason: str, retry: bool) -> None:
        self.failure = reason
        self.loop.quit()

    def finish(self) -> bool:
        self.wall_end = time.monotonic()
        self.cpu_end = process_seconds()
        self.loop.quit()
        return False

    def give_up(self) -> bool:
        if self.wall_start is None:
            self.failure = f"no frame arrived within {PICKER_WAIT_SECONDS} s"
            self.loop.quit()
        return False


def process_seconds() -> float:
    times = os.times()
    return times.user + times.system


def run(
    path: Path,
    seconds: float,
    width: int,
    fps: int,
    synthetic: pipelines.SourceSpec | None = None,
) -> int:
    init()
    backend = pipelines.SYNTHETIC if synthetic is not None else pipelines.choose_backend(os.environ)
    restore_token = None
    try:
        restore_token = config_store.load(path).restore_token
    except config_store.ConfigError:
        pass
    loop = GLib.MainLoop()
    probe = Probe(seconds, path, loop)
    capture = ScreenCapture(
        backend, restore_token, probe.frame, probe.size, probe.restore_token, probe.ended, synthetic
    )
    print(f"capturing through {backend} for {seconds:g} s at up to {fps} fps, width {width}", flush=True)
    capture.start(width, fps)
    GLib.timeout_add_seconds(PICKER_WAIT_SECONDS, probe.give_up)
    loop.run()
    capture.stop()
    if probe.last is None:
        print(f"capture failed: {probe.failure or 'no frame arrived'}")
        return 1
    frame = probe.last
    color = average_color(frame.rgb)
    if probe.screen is not None:
        print(f"screen: {probe.screen[0]}x{probe.screen[1]}")
    print(f"frame: {frame.width}x{frame.height}")
    rate = probe.meter.rate()
    print(f"frames per second: {rate:.1f}")
    if rate < STATIC_RATE:
        print("the screen barely changed; the desktop sends frames only when something on it moves")
    print(f"average color of the last frame: {hex_color(color)} (red {color[0]}, green {color[1]}, blue {color[2]})")
    if probe.cpu_start is not None and probe.cpu_end is not None and probe.wall_end and probe.wall_start:
        share = 100 * (probe.cpu_end - probe.cpu_start) / (probe.wall_end - probe.wall_start)
        print(f"processor use: {share:.1f} percent of one core")
    if probe.failure is not None:
        print(f"capture stopped early: {probe.failure}")
        return 1
    return 0
