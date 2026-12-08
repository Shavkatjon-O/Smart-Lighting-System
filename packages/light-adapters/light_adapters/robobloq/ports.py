import sys
from collections.abc import Iterable
from typing import Protocol

VENDOR_ID = 0x1A86
PRODUCT_ID = 0xFE07
VENDOR_PAGE = 0xFF00


class Device(Protocol):
    def write(self, report: bytes) -> None: ...

    def read(self, timeout: float) -> bytes | None: ...

    def close(self) -> None: ...


class Ports(Protocol):
    def candidates(self) -> list[str]: ...

    def open(self, address: str) -> Device: ...


def system_ports(patterns: Iterable[str] = ("/dev/hidraw*",), sysfs: str = "/sys") -> Ports:
    from light_adapters.robobloq.hidapi import HidapiPorts
    from light_adapters.robobloq.hidraw import HidrawPorts

    if sys.platform == "win32":
        return HidapiPorts()
    return HidrawPorts(patterns, sysfs)
