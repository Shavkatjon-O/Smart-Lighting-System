import glob
import os
import select
import stat
from collections.abc import Iterable
from contextlib import suppress
from pathlib import Path

from light_adapters.robobloq.packets import REPORT_SIZE
from light_adapters.robobloq.ports import PRODUCT_ID, VENDOR_ID, VENDOR_PAGE

DESCRIPTOR_START = bytes([0x06, VENDOR_PAGE & 0xFF, VENDOR_PAGE >> 8])


class Hidraw:
    def __init__(self, descriptor: int) -> None:
        self.descriptor = descriptor

    @classmethod
    def open(cls, path: str) -> "Hidraw":
        return cls(os.open(path, os.O_RDWR | os.O_NONBLOCK | os.O_CLOEXEC))

    def write(self, report: bytes) -> None:
        os.write(self.descriptor, report)

    def read(self, timeout: float) -> bytes | None:
        ready, _, _ = select.select([self.descriptor], [], [], max(0.0, timeout))
        if not ready:
            return None
        try:
            data = os.read(self.descriptor, REPORT_SIZE)
        except BlockingIOError:
            return None
        return data or None

    def close(self) -> None:
        if self.descriptor < 0:
            return
        with suppress(OSError):
            os.close(self.descriptor)
        self.descriptor = -1


class HidrawPorts:
    def __init__(self, patterns: Iterable[str] = ("/dev/hidraw*",), sysfs: str = "/sys") -> None:
        self.patterns = [pattern for pattern in patterns if pattern]
        self.sysfs = Path(sysfs)

    def matches(self, path: str) -> bool:
        try:
            info = os.stat(path)
        except OSError:
            return False
        if not stat.S_ISCHR(info.st_mode):
            return False
        node = self.sysfs / "dev" / "char" / f"{os.major(info.st_rdev)}:{os.minor(info.st_rdev)}" / "device"
        try:
            uevent = (node / "uevent").read_text()
            descriptor = (node / "report_descriptor").read_bytes()
        except OSError:
            return False
        return f"HID_ID=0003:{VENDOR_ID:08X}:{PRODUCT_ID:08X}" in uevent and descriptor.startswith(DESCRIPTOR_START)

    def candidates(self) -> list[str]:
        seen: set[int] = set()
        paths: list[str] = []
        for pattern in self.patterns:
            for path in sorted(glob.glob(pattern)):
                try:
                    device = os.stat(path).st_rdev
                except OSError:
                    continue
                if device in seen or not self.matches(path):
                    continue
                seen.add(device)
                paths.append(path)
        return paths

    def open(self, address: str) -> Hidraw:
        return Hidraw.open(address)
