import logging
from collections.abc import Callable

from screen_agent.bindings import Gio, GLib

log = logging.getLogger("screen_agent")

SCREENSAVER_NAME = "org.gnome.ScreenSaver"
SCREENSAVER_PATH = "/org/gnome/ScreenSaver"
SCREENSAVER_INTERFACE = "org.gnome.ScreenSaver"

LOGIN_NAME = "org.freedesktop.login1"
LOGIN_PATH = "/org/freedesktop/login1"
LOGIN_INTERFACE = "org.freedesktop.login1.Manager"


class DesktopWatch:
    def __init__(
        self,
        on_lock: Callable[[bool], None],
        on_sleep: Callable[[bool], None],
        session_bus: Gio.DBusConnection | None = None,
        system_bus: Gio.DBusConnection | None = None,
    ) -> None:
        self.on_lock = on_lock
        self.on_sleep = on_sleep
        self.subscriptions: list[tuple[Gio.DBusConnection, int]] = []
        self.session_bus = session_bus or connect(Gio.BusType.SESSION)
        self.system_bus = system_bus or connect(Gio.BusType.SYSTEM)

    def start(self) -> None:
        if self.session_bus is not None:
            self.subscribe(
                self.session_bus,
                SCREENSAVER_NAME,
                SCREENSAVER_INTERFACE,
                "ActiveChanged",
                SCREENSAVER_PATH,
                self.on_lock,
            )
            self.session_bus.call(
                SCREENSAVER_NAME,
                SCREENSAVER_PATH,
                SCREENSAVER_INTERFACE,
                "GetActive",
                None,
                GLib.VariantType("(b)"),
                Gio.DBusCallFlags.NO_AUTO_START,
                5000,
                None,
                self.lock_state_read,
            )
        if self.system_bus is not None:
            self.subscribe(self.system_bus, LOGIN_NAME, LOGIN_INTERFACE, "PrepareForSleep", LOGIN_PATH, self.on_sleep)

    def subscribe(
        self,
        bus: Gio.DBusConnection,
        sender: str,
        interface: str,
        member: str,
        path: str,
        handler: Callable[[bool], None],
    ) -> None:
        def received(connection, signal_sender, signal_path, signal_interface, signal_name, parameters, *data) -> None:
            values = parameters.unpack()
            if values and isinstance(values[0], bool):
                handler(values[0])

        subscription = bus.signal_subscribe(sender, interface, member, path, None, Gio.DBusSignalFlags.NONE, received)
        self.subscriptions.append((bus, subscription))

    def lock_state_read(self, bus: Gio.DBusConnection, result: Gio.AsyncResult, *data) -> None:
        try:
            active = bus.call_finish(result).unpack()[0]
        except GLib.Error:
            return
        if active:
            self.on_lock(True)

    def stop(self) -> None:
        for bus, subscription in self.subscriptions:
            bus.signal_unsubscribe(subscription)
        self.subscriptions = []


def connect(kind: Gio.BusType) -> Gio.DBusConnection | None:
    try:
        return Gio.bus_get_sync(kind, None)
    except GLib.Error as error:
        name = "session" if kind == Gio.BusType.SESSION else "system"
        log.warning("cannot watch the %s bus: %s", name, error.message)
        return None
