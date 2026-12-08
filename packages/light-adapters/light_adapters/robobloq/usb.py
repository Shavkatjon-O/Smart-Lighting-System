import asyncio
import time
from collections.abc import Callable, Iterable, Sequence
from contextlib import suppress

from light_adapters.models import Color, DiscoveredLight, LightState, kelvin_to_rgb
from light_adapters.robobloq import packets
from light_adapters.robobloq.catalog import MODEL
from light_adapters.robobloq.ports import Device, Ports, system_ports

DEFAULT_LOOK = [kelvin_to_rgb(2700)]
DRAIN_LIMIT = 128

Builder = Callable[["Bar"], list[bytes]]


class Bar:
    def __init__(self, path: str, device: Device) -> None:
        self.path = path
        self.device = device
        self.lock = asyncio.Lock()
        self.counter = packets.Counter()
        self.last_sent = 0.0
        self.writes = 0
        self.leds = 0
        self.on = True
        self.look: list[Color] | None = None
        self.closed = False
        self.released = False
        self.revert: asyncio.Task | None = None


def exchange(device: Device, packet: bytes, timeout: float) -> bytes | None:
    for _ in range(DRAIN_LIMIT):
        if device.read(0) is None:
            break
    device.write(packets.report(packet))
    deadline = time.monotonic() + timeout
    while (left := deadline - time.monotonic()) > 0:
        data = device.read(left)
        if data and data[:2] == b"RB" and len(data) > 4 and data[4] == packet[4]:
            return bytes(data)
    return None


async def blocking[T](call: Callable[..., T], *args: object) -> T:
    job = asyncio.ensure_future(asyncio.to_thread(call, *args))
    try:
        return await asyncio.shield(job)
    except asyncio.CancelledError:
        with suppress(Exception):
            await job
        raise


class UsbTransport:
    def __init__(
        self,
        devices: Iterable[str] = ("/dev/hidraw*",),
        sysfs: str = "/sys",
        command_gap: float = 0.01,
        frame_gap: float = 0.003,
        revert_delay: float = 0.15,
        ports: Ports | None = None,
    ) -> None:
        self.ports = ports or system_ports(devices, sysfs)
        self.command_gap = command_gap
        self.frame_gap = frame_gap
        self.revert_delay = revert_delay
        self.bars: dict[str, Bar] = {}

    async def start(self) -> None:
        return None

    async def close(self) -> None:
        for bar in list(self.bars.values()):
            self.discard(bar)

    def candidates(self) -> list[str]:
        return self.ports.candidates()

    def bar(self, path: str) -> Bar:
        existing = self.bars.get(path)
        if existing is not None and not existing.closed:
            return existing
        bar = Bar(path, self.ports.open(path))
        self.bars[path] = bar
        return bar

    def discard(self, bar: Bar) -> None:
        if bar.closed:
            return
        bar.closed = True
        if self.bars.get(bar.path) is bar:
            del self.bars[bar.path]
        if not bar.lock.locked():
            self.release(bar)
        if bar.revert is not None and bar.revert is not asyncio.current_task():
            bar.revert.cancel()

    def release(self, bar: Bar) -> None:
        if bar.released:
            return
        bar.released = True
        with suppress(OSError):
            bar.device.close()

    async def pace(self, bar: Bar, gap: float) -> None:
        wait = bar.last_sent + gap - time.monotonic()
        if wait > 0:
            await asyncio.sleep(wait)

    async def send(self, address: str, build: Builder, frame: bool = False) -> Bar:
        bar = self.bar(address)
        async with bar.lock:
            gap = self.frame_gap if frame else self.command_gap
            try:
                for packet in build(bar):
                    if bar.closed:
                        raise OSError(f"{address} is gone")
                    await self.pace(bar, gap)
                    await blocking(bar.device.write, packets.report(packet))
                    bar.last_sent = time.monotonic()
                    bar.writes += 1
            except OSError:
                self.discard(bar)
                raise
            finally:
                if bar.closed:
                    self.release(bar)
        return bar

    async def query(self, address: str, timeout: float = 1.0) -> packets.DeviceInfo | None:
        bar = self.bar(address)
        async with bar.lock:
            try:
                if bar.closed:
                    raise OSError(f"{address} is gone")
                await self.pace(bar, self.command_gap)
                reply = await blocking(exchange, bar.device, packets.info(bar.counter.next()), timeout)
                bar.last_sent = time.monotonic()
            except OSError:
                self.discard(bar)
                raise
            finally:
                if bar.closed:
                    self.release(bar)
        details = packets.parse_info(reply) if reply else None
        if details is not None and 0 < details.leds < packets.TO_END:
            bar.leds = details.leds
        return details

    async def scan(self, timeout: float = 3.0, targets: Iterable[str] = ()) -> list[DiscoveredLight]:
        found: list[DiscoveredLight] = []
        for path in await asyncio.to_thread(self.candidates):
            try:
                details = await self.query(path, min(timeout, 1.0))
            except OSError:
                continue
            if details is None:
                continue
            found.append(
                DiscoveredLight(
                    device_id=f"usb-{details.uuid}",
                    model=MODEL,
                    address=path,
                    versions={"firmware": details.firmware, "leds": str(details.leds)},
                )
            )
        return found

    async def status(self, address: str, timeout: float = 1.5) -> LightState | None:
        try:
            details = await self.query(address, timeout)
        except OSError:
            return None
        bar = self.bars.get(address)
        if details is None or bar is None:
            return None
        return LightState(on=bar.on, brightness=details.brightness, color=None, kelvin=None)

    async def show(self, address: str, look: list[Color]) -> None:
        def build(bar: Bar) -> list[bytes]:
            if len(look) == 1:
                return [packets.solid(bar.counter.next(), look[0])]
            return [packets.paint(bar.counter.next(), look, bar.leds)]

        bar = await self.send(address, build)
        bar.look = look
        bar.on = True

    async def power(self, address: str, on: bool) -> None:
        if on:
            bar = self.bar(address)
            await self.show(address, bar.look or DEFAULT_LOOK)
            return
        bar = await self.send(address, lambda target: [packets.turn_off(target.counter.next())])
        bar.on = False

    async def brightness(self, address: str, percent: int) -> None:
        bar = self.bar(address)
        if not bar.on:
            await self.show(address, bar.look or DEFAULT_LOOK)
        await self.send(address, lambda target: [packets.brightness(target.counter.next(), max(1, percent))])

    async def color(self, address: str, color: Color, frame: bool = False) -> None:
        if frame:
            await self.frame(address, [color])
            return
        await self.show(address, [color])

    async def kelvin(self, address: str, kelvin: int) -> None:
        await self.show(address, [kelvin_to_rgb(kelvin)])

    async def segments(self, address: str, colors: Sequence[Color]) -> None:
        await self.show(address, list(colors))

    async def pt_real(self, address: str, commands: Sequence[bytes]) -> None:
        raise ValueError("a usb light bar takes no scene or music packets")

    async def realtime(self, address: str, on: bool) -> None:
        bar = self.bars.get(address)
        if bar is None or bar.closed:
            return
        if bar.revert is not None:
            bar.revert.cancel()
            bar.revert = None
        if not on:
            bar.revert = asyncio.create_task(self.restore(bar, bar.writes))

    async def restore(self, bar: Bar, mark: int) -> None:
        await asyncio.sleep(self.revert_delay)
        bar.revert = None
        if bar.closed or bar.writes != mark or bar.look is None or not bar.on:
            return
        with suppress(OSError):
            await self.show(bar.path, bar.look)

    async def frame(self, address: str, colors: Sequence[Color], blend: bool = False) -> None:
        await self.send(address, lambda bar: packets.frames(bar.counter, colors, bar.leds), frame=True)
