import os
import secrets
from collections.abc import Callable
from dataclasses import dataclass

from screen_agent.bindings import Gio, GLib

BUS_NAME = "org.freedesktop.portal.Desktop"
OBJECT_PATH = "/org/freedesktop/portal/desktop"
SCREENCAST = "org.freedesktop.portal.ScreenCast"
REQUEST = "org.freedesktop.portal.Request"
SESSION = "org.freedesktop.portal.Session"
PROPERTIES = "org.freedesktop.DBus.Properties"

MONITOR = 1
CURSOR_HIDDEN = 1
CURSOR_EMBEDDED = 2
PERSIST_UNTIL_REVOKED = 2

CANCELLED = 1


class PortalError(Exception):
    pass


class PortalCancelled(PortalError):
    pass


@dataclass(frozen=True)
class Stream:
    fd: int
    node: int
    width: int
    height: int
    restore_token: str | None


def new_token() -> str:
    return f"sls{secrets.token_hex(8)}"


def describe_dbus_error(error: GLib.Error) -> str:
    return Gio.DBusError.get_remote_error(error) or error.message


class ScreenCastPortal:
    def __init__(self, bus: Gio.DBusConnection | None = None) -> None:
        self.bus = bus or Gio.bus_get_sync(Gio.BusType.SESSION, None)
        self.sender = self.bus.get_unique_name().lstrip(":").replace(".", "_")
        self.session: str | None = None
        self.request: str | None = None
        self.subscriptions: list[int] = []
        self.closed_subscription: int | None = None
        self.active = False
        self.version = 0
        self.cursor_mode = CURSOR_EMBEDDED
        self.restore_token: str | None = None
        self.on_ready: Callable[[Stream], None] | None = None
        self.on_failed: Callable[[Exception], None] | None = None
        self.on_closed: Callable[[], None] | None = None

    def property(self, name: str):
        reply = self.bus.call_sync(
            BUS_NAME,
            OBJECT_PATH,
            PROPERTIES,
            "Get",
            GLib.Variant("(ss)", (SCREENCAST, name)),
            GLib.VariantType("(v)"),
            Gio.DBusCallFlags.NONE,
            5000,
            None,
        )
        return reply.unpack()[0]

    def open(
        self,
        restore_token: str | None,
        on_ready: Callable[[Stream], None],
        on_failed: Callable[[Exception], None],
        on_closed: Callable[[], None],
    ) -> None:
        self.on_ready, self.on_failed, self.on_closed = on_ready, on_failed, on_closed
        self.active = True
        try:
            version = int(self.property("version"))
            cursor_modes = int(self.property("AvailableCursorModes")) if version >= 2 else 0
        except GLib.Error as error:
            self.fail(PortalError(f"the screen cast portal is not available: {describe_dbus_error(error)}"))
            return
        self.version = version
        self.cursor_mode = CURSOR_HIDDEN if cursor_modes & CURSOR_HIDDEN else CURSOR_EMBEDDED
        self.restore_token = restore_token
        session_token = new_token()
        self.call_request(
            "CreateSession",
            lambda token: GLib.Variant(
                "(a{sv})",
                ({"handle_token": GLib.Variant("s", token), "session_handle_token": GLib.Variant("s", session_token)},),
            ),
            self.session_created,
        )

    def call_request(self, method: str, parameters: Callable[[str], GLib.Variant], on_response) -> None:
        token = new_token()
        path = f"{OBJECT_PATH}/request/{self.sender}/{token}"
        self.request = path
        subscription = self.bus.signal_subscribe(
            BUS_NAME,
            REQUEST,
            "Response",
            path,
            None,
            Gio.DBusSignalFlags.NONE,
            lambda bus, sender, signal_path, interface, signal, parameters, *data: self.response_received(
                path, signal_path, method, parameters, on_response
            ),
        )
        self.subscriptions.append(subscription)

        def returned(bus: Gio.DBusConnection, result: Gio.AsyncResult, *data) -> None:
            try:
                bus.call_finish(result)
            except GLib.Error as error:
                self.fail(PortalError(f"{method} failed: {describe_dbus_error(error)}"))

        self.bus.call(
            BUS_NAME,
            OBJECT_PATH,
            SCREENCAST,
            method,
            parameters(token),
            GLib.VariantType("(o)"),
            Gio.DBusCallFlags.NONE,
            -1,
            None,
            returned,
        )

    def response_received(self, expected: str, path: str, method: str, parameters: GLib.Variant, on_response) -> None:
        if path != expected:
            return
        self.forget_subscriptions()
        if self.request == path:
            self.request = None
        if not self.active:
            return
        code, results = parameters.unpack()
        if code == CANCELLED:
            self.fail(PortalCancelled("the screen picker was cancelled"))
            return
        if code != 0:
            self.fail(PortalError(f"{method} was refused by the portal (response {code})"))
            return
        try:
            on_response(results)
        except PortalError as error:
            self.fail(error)

    def session_created(self, results: dict) -> None:
        session = results.get("session_handle")
        if not isinstance(session, str) or not session:
            raise PortalError("the portal did not return a session")
        self.session = session
        self.closed_subscription = self.bus.signal_subscribe(
            BUS_NAME,
            SESSION,
            "Closed",
            session,
            None,
            Gio.DBusSignalFlags.NONE,
            lambda *arguments: self.session_closed(),
        )
        options = {
            "types": GLib.Variant("u", MONITOR),
            "multiple": GLib.Variant("b", False),
        }
        if self.version >= 2:
            options["cursor_mode"] = GLib.Variant("u", self.cursor_mode)
        if self.version >= 4:
            options["persist_mode"] = GLib.Variant("u", PERSIST_UNTIL_REVOKED)
            if self.restore_token:
                options["restore_token"] = GLib.Variant("s", self.restore_token)

        def parameters(token: str) -> GLib.Variant:
            return GLib.Variant("(oa{sv})", (session, {"handle_token": GLib.Variant("s", token), **options}))

        self.call_request("SelectSources", parameters, self.sources_selected)

    def sources_selected(self, results: dict) -> None:
        session = self.session

        def parameters(token: str) -> GLib.Variant:
            return GLib.Variant("(osa{sv})", (session, "", {"handle_token": GLib.Variant("s", token)}))

        self.call_request("Start", parameters, self.started)

    def started(self, results: dict) -> None:
        streams = results.get("streams") or []
        if not streams:
            raise PortalError("the portal started without a stream")
        node, properties = streams[0]
        size = properties.get("size") or (0, 0)
        restore_token = results.get("restore_token")
        restore_token = restore_token if isinstance(restore_token, str) and restore_token else None
        session = self.session

        def opened(bus: Gio.DBusConnection, result: Gio.AsyncResult, *data) -> None:
            if not self.active:
                return
            try:
                reply, fd_list = bus.call_with_unix_fd_list_finish(result)
            except GLib.Error as error:
                self.fail(PortalError(f"OpenPipeWireRemote failed: {describe_dbus_error(error)}"))
                return
            index = reply.unpack()[0]
            descriptors = fd_list.steal_fds() if fd_list is not None else []
            if not 0 <= index < len(descriptors):
                for descriptor in descriptors:
                    os.close(descriptor)
                self.fail(PortalError("the portal did not return a PipeWire descriptor"))
                return
            for position, descriptor in enumerate(descriptors):
                if position != index:
                    os.close(descriptor)
            stream = Stream(
                fd=descriptors[index],
                node=int(node),
                width=int(size[0]),
                height=int(size[1]),
                restore_token=restore_token,
            )
            if self.on_ready is not None:
                self.on_ready(stream)

        self.bus.call_with_unix_fd_list(
            BUS_NAME,
            OBJECT_PATH,
            SCREENCAST,
            "OpenPipeWireRemote",
            GLib.Variant("(oa{sv})", (session, {})),
            GLib.VariantType("(h)"),
            Gio.DBusCallFlags.NONE,
            -1,
            None,
            None,
            opened,
        )

    def session_closed(self) -> None:
        if not self.active:
            return
        self.session = None
        self.close()
        if self.on_closed is not None:
            self.on_closed()

    def fail(self, error: Exception) -> None:
        if not self.active:
            return
        self.close()
        if self.on_failed is not None:
            self.on_failed(error)

    def forget_subscriptions(self) -> None:
        for subscription in self.subscriptions:
            self.bus.signal_unsubscribe(subscription)
        self.subscriptions = []

    def close(self) -> None:
        self.active = False
        self.forget_subscriptions()
        if self.closed_subscription is not None:
            self.bus.signal_unsubscribe(self.closed_subscription)
            self.closed_subscription = None
        request, self.request = self.request, None
        session, self.session = self.session, None
        if request is not None:
            self.call_quietly(request, REQUEST)
        if session is not None:
            self.call_quietly(session, SESSION)

    def call_quietly(self, path: str, interface: str) -> None:
        try:
            self.bus.call_sync(BUS_NAME, path, interface, "Close", None, None, Gio.DBusCallFlags.NONE, 2000, None)
        except GLib.Error:
            pass
