from contextlib import suppress
from types import ModuleType

from light_adapters.robobloq.packets import REPORT_SIZE
from light_adapters.robobloq.ports import PRODUCT_ID, VENDOR_ID, VENDOR_PAGE


def load_library() -> ModuleType:
    import hid

    return hid


class Hidapi:
    def __init__(self, handle: object) -> None:
        self.handle = handle
        self.closed = False

    def write(self, report: bytes) -> None:
        try:
            written = self.handle.write(report)
        except (OSError, ValueError) as error:
            raise OSError(f"usb write failed: {error}") from error
        if written < 0:
            raise OSError(f"usb write failed: {self.handle.error()}")

    def read(self, timeout: float) -> bytes | None:
        try:
            data = self.handle.read(REPORT_SIZE, max(0, round(timeout * 1000)))
        except (OSError, ValueError) as error:
            raise OSError(f"usb read failed: {error}") from error
        return bytes(data) if data else None

    def close(self) -> None:
        if self.closed:
            return
        self.closed = True
        with suppress(Exception):
            self.handle.close()


class HidapiPorts:
    def __init__(self, library: ModuleType | None = None) -> None:
        self.library = library

    def hid(self) -> ModuleType:
        if self.library is None:
            self.library = load_library()
        return self.library

    def candidates(self) -> list[str]:
        paths: list[str] = []
        for entry in self.hid().enumerate(VENDOR_ID, PRODUCT_ID):
            if entry.get("usage_page") != VENDOR_PAGE:
                continue
            path = entry.get("path")
            text = path.decode() if isinstance(path, bytes) else str(path)
            if text and text not in paths:
                paths.append(text)
        return sorted(paths)

    def open(self, address: str) -> Hidapi:
        handle = self.hid().device()
        try:
            handle.open_path(address.encode())
            handle.set_nonblocking(1)
        except (OSError, ValueError) as error:
            with suppress(Exception):
                handle.close()
            raise OSError(f"cannot open {address}: {error}") from error
        return Hidapi(handle)
