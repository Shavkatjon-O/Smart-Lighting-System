import asyncio
from collections.abc import Iterable, Sequence

from light_adapters.govee import LanTransport
from light_adapters.models import Color, DiscoveredLight, LightState
from light_adapters.robobloq import UsbTransport

USB_PREFIXES = ("/", "\\\\")


def is_usb(address: str) -> bool:
    return address.startswith(USB_PREFIXES)


class Transports:
    def __init__(self, lan: LanTransport, usb: UsbTransport | None = None) -> None:
        self.lan = lan
        self.usb = usb

    def pick(self, address: str) -> LanTransport | UsbTransport:
        if not is_usb(address):
            return self.lan
        if self.usb is None:
            raise ValueError(f"usb lights are switched off, so {address} cannot be reached")
        return self.usb

    async def start(self) -> None:
        await self.lan.start()
        if self.usb is not None:
            await self.usb.start()

    async def close(self) -> None:
        await self.lan.close()
        if self.usb is not None:
            await self.usb.close()

    async def scan(self, timeout: float = 3.0, targets: Iterable[str] = ()) -> list[DiscoveredLight]:
        jobs = [self.lan.scan(timeout=timeout, targets=targets)]
        if self.usb is not None:
            jobs.append(self.usb.scan(timeout=timeout))
        found: list[DiscoveredLight] = []
        for result in await asyncio.gather(*jobs):
            found.extend(result)
        return found

    async def status(self, address: str, timeout: float = 1.5) -> LightState | None:
        return await self.pick(address).status(address, timeout)

    async def power(self, address: str, on: bool) -> None:
        await self.pick(address).power(address, on)

    async def brightness(self, address: str, percent: int) -> None:
        await self.pick(address).brightness(address, percent)

    async def color(self, address: str, color: Color, frame: bool = False) -> None:
        await self.pick(address).color(address, color, frame=frame)

    async def kelvin(self, address: str, kelvin: int) -> None:
        await self.pick(address).kelvin(address, kelvin)

    async def segments(self, address: str, colors: Sequence[Color]) -> None:
        await self.pick(address).segments(address, colors)

    async def pt_real(self, address: str, commands: Sequence[bytes]) -> None:
        await self.pick(address).pt_real(address, commands)

    async def realtime(self, address: str, on: bool) -> None:
        await self.pick(address).realtime(address, on)

    async def frame(self, address: str, colors: Sequence[Color], blend: bool = False) -> None:
        await self.pick(address).frame(address, colors, blend=blend)
