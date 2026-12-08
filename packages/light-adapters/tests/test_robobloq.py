import asyncio
import os
import queue
import socket
import threading

import pytest

from light_adapters import Color
from light_adapters.catalog import describe
from light_adapters.robobloq import HidapiPorts, UsbTransport, packets
from light_adapters.robobloq.hidraw import Hidraw
from light_adapters.robobloq.usb import exchange
from light_adapters.transports import Transports, is_usb

RED = Color(255, 0, 0)
BLUE = Color(0, 0, 255)
PATH = "/dev/test-light-bar"


def test_command_carries_length_sequence_and_sum():
    packet = packets.command(7, packets.BRIGHTNESS, bytes([200]))
    assert packet[:6] == bytes([0x52, 0x42, 7, 7, 0x87, 200])
    assert packet[6] == sum(packet[:6]) % 256


def test_stream_has_a_two_byte_length():
    packet = packets.stream(3, bytes([1, 255, 0, 0, 1]))
    assert packet[:6] == bytes([0x53, 0x43, 0x00, 12, 3, 0x80])
    assert len(packet) == 12 and packet[-1] == sum(packet[:-1]) % 256


def test_report_pads_to_one_unnumbered_report():
    report = packets.report(packets.info(1))
    assert len(report) == 65 and report[0] == 0 and report[1:3] == b"RB"
    with pytest.raises(ValueError):
        packets.report(bytes(65))


def test_brightness_maps_percent_to_the_register():
    assert packets.level(100) == 255 and packets.level(0) == 0 and packets.level(150) == 255
    assert packets.percent(255) == 100 and packets.percent(128) == 50


def test_sections_spread_zones_over_the_leds_and_merge_runs():
    assert packets.sections([RED, BLUE], 10) == [(1, 5, RED), (6, 10, BLUE)]
    assert packets.sections([RED, RED, BLUE], 6) == [(1, 4, RED), (5, 6, BLUE)]
    assert packets.sections([RED], 0) == [(1, packets.TO_END, RED)]


def test_fitted_sections_fit_one_report():
    colors = [Color(index * 10, 0, 0) for index in range(15)]
    items = packets.fitted(colors, 25)
    assert len(items) <= packets.SECTION_LIMIT
    assert len(packets.paint(1, colors, 25)) <= packets.REPORT_SIZE


def test_frames_split_into_reports_of_eleven_sections():
    counter = packets.Counter()
    colors = [Color(index, 0, 0) for index in range(25)]
    frames = packets.frames(counter, colors, 25)
    assert len(frames) == 3
    assert all(len(frame) <= packets.REPORT_SIZE for frame in frames)
    assert [frame[4] for frame in frames] == [1, 2, 3]


def test_counter_wraps_before_255():
    counter = packets.Counter()
    counter.value = 254
    assert counter.next() == 1


def reply(sequence: int, leds: int = 25, level: int = 128) -> bytes:
    body = bytearray(64)
    body[0:5] = b"RB" + bytes([25, sequence, packets.READ_INFO])
    body[11] = leds
    body[12:20] = bytes(range(1, 9))
    body[20] = level
    body[21:24] = bytes([1, 9, 5])
    return bytes(body)


def test_parse_info_reads_leds_uuid_brightness_and_firmware():
    details = packets.parse_info(reply(4))
    assert details == packets.DeviceInfo(uuid="0102030405060708", leds=25, brightness=50, firmware="1.9.5")
    assert packets.parse_info(b"SC" + bytes(30)) is None


class FakeBar:
    def __init__(self) -> None:
        self.replies: queue.Queue[bytes] = queue.Queue()
        self.packets: list[bytes] = []
        self.closed = False

    def write(self, report: bytes) -> None:
        if self.closed:
            raise OSError("closed")
        assert len(report) == 65 and report[0] == 0
        data = report[1:]
        size = int.from_bytes(data[2:4], "big") if data[:2] == b"SC" else data[2]
        packet = data[:size]
        self.packets.append(packet)
        if packet[:2] == b"RB" and packet[4] == packets.READ_INFO:
            self.replies.put(reply(packet[3]))

    def read(self, timeout: float) -> bytes | None:
        try:
            if timeout <= 0:
                return self.replies.get_nowait()
            return self.replies.get(timeout=timeout)
        except queue.Empty:
            return None

    def close(self) -> None:
        self.closed = True

    def actions(self) -> list[int]:
        return [packet[5] if packet[:2] == b"SC" else packet[4] for packet in self.packets]


class FakePorts:
    def __init__(self, bar: FakeBar) -> None:
        self.bar = bar
        self.opened = 0

    def candidates(self) -> list[str]:
        return [PATH]

    def open(self, address: str) -> FakeBar:
        self.opened += 1
        return self.bar


@pytest.fixture
async def wired():
    bar = FakeBar()
    transport = UsbTransport(ports=FakePorts(bar), command_gap=0.0, frame_gap=0.0, revert_delay=0.02)
    yield transport, bar
    await transport.close()


async def test_scan_reads_the_bar(wired):
    transport, _ = wired
    found = await transport.scan()
    assert len(found) == 1
    assert found[0].device_id == "usb-0102030405060708"
    assert found[0].model == "SYNCLIGHT" and found[0].address == PATH
    assert found[0].versions == {"firmware": "1.9.5", "leds": "25"}
    assert transport.bars[PATH].leds == 25


async def test_status_reports_tracked_power_and_device_brightness(wired):
    transport, _ = wired
    state = await transport.status(PATH)
    assert state.on and state.brightness == 50
    await transport.power(PATH, False)
    state = await transport.status(PATH)
    assert not state.on


async def test_power_on_repaints_the_last_look(wired):
    transport, bar = wired
    await transport.color(PATH, RED)
    await transport.power(PATH, False)
    await transport.power(PATH, True)
    assert bar.actions() == [packets.SECTION_LED, packets.TURN_OFF, packets.SECTION_LED]
    assert bar.packets[0][5:10] == bytes([1, 255, 0, 0, packets.TO_END])
    assert bar.packets[-1][5:10] == bytes([1, 255, 0, 0, packets.TO_END])


async def test_brightness_turns_an_off_bar_on_first(wired):
    transport, bar = wired
    await transport.power(PATH, False)
    await transport.brightness(PATH, 100)
    assert bar.actions() == [packets.TURN_OFF, packets.SECTION_LED, packets.BRIGHTNESS]
    assert bar.packets[-1][5] == 255


async def test_frames_stream_and_realtime_off_restores_the_look(wired):
    transport, bar = wired
    await transport.scan()
    await transport.segments(PATH, [RED, BLUE])
    await transport.realtime(PATH, True)
    await transport.frame(PATH, [Color(index * 10, 0, 0) for index in range(15)])
    await transport.realtime(PATH, False)
    await asyncio.sleep(0.1)
    actions = bar.actions()
    assert actions[-4:] == [packets.SECTION_LED, packets.SYNC_SCREEN, packets.SYNC_SCREEN, packets.SECTION_LED]
    assert bar.packets[-1][5:15] == bytes([1, 255, 0, 0, 13, 14, 0, 0, 255, 25])


async def test_a_new_command_cancels_the_restore(wired):
    transport, bar = wired
    await transport.color(PATH, RED)
    await transport.frame(PATH, [BLUE])
    await transport.realtime(PATH, False)
    await transport.power(PATH, False)
    await asyncio.sleep(0.1)
    assert bar.actions() == [packets.SECTION_LED, packets.SYNC_SCREEN, packets.TURN_OFF]


async def test_scenes_are_refused(wired):
    transport, _ = wired
    with pytest.raises(ValueError):
        await transport.pt_real(PATH, [bytes(20)])


class Recorder:
    def __init__(self, name: str) -> None:
        self.name = name
        self.calls: list[tuple[str, str]] = []

    async def power(self, address: str, on: bool) -> None:
        self.calls.append((self.name, address))

    async def scan(self, timeout: float = 3.0, targets=()) -> list:
        return [self.name]


async def test_transports_route_device_paths_to_usb():
    lan, usb = Recorder("lan"), Recorder("usb")
    transports = Transports(lan, usb)
    await transports.power("192.168.1.50", True)
    await transports.power(PATH, True)
    assert lan.calls == [("lan", "192.168.1.50")] and usb.calls == [("usb", PATH)]
    assert await transports.scan() == ["lan", "usb"]
    with pytest.raises(ValueError):
        Transports(lan).pick(PATH)


def test_catalog_knows_the_light_bar():
    name, capabilities = describe("SYNCLIGHT")
    assert name == "SyncLight USB Light Bar"
    assert capabilities.realtime and capabilities.segments == 15 and not capabilities.scenes
    assert describe("H619A")[1].scenes


def test_windows_device_paths_are_usb():
    assert is_usb("/dev/hidraw2")
    assert is_usb("\\\\?\\HID#VID_1A86&PID_FE07&MI_00#7&1&0&0000#{4d1e55b2-f16f-11cf-88cb-001111000030}")
    assert not is_usb("192.168.1.50")


def test_exchange_skips_stale_reports_and_other_replies():
    bar = FakeBar()
    bar.replies.put(b"RB" + bytes([7, 1, packets.SECTION_LED]) + bytes(59))
    bar.replies.put(b"RB" + bytes([7, 2, packets.TURN_OFF]) + bytes(59))
    answer = exchange(bar, packets.info(5), 0.5)
    assert answer is not None and packets.parse_info(answer).leds == 25
    assert bar.replies.empty() and bar.actions() == [packets.READ_INFO]


def test_exchange_gives_up_after_the_timeout():
    class Silent(FakeBar):
        def write(self, report: bytes) -> None:
            self.packets.append(report[1:])

    assert exchange(Silent(), packets.info(5), 0.05) is None


async def test_a_lost_bar_is_released_and_reopened(wired):
    transport, bar = wired
    await transport.color(PATH, RED)
    bar.closed = True
    with pytest.raises(OSError):
        await transport.color(PATH, BLUE)
    assert PATH not in transport.bars
    bar.closed = False
    await transport.color(PATH, BLUE)
    assert transport.ports.opened == 2


def test_hidraw_writes_reports_and_reads_with_a_timeout():
    host, device = socket.socketpair(socket.AF_UNIX, socket.SOCK_SEQPACKET)
    port = Hidraw(host.detach())
    os.set_blocking(port.descriptor, False)
    try:
        port.write(packets.report(packets.info(1)))
        assert device.recv(128)[1:3] == b"RB"
        assert port.read(0.01) is None
        device.send(reply(1))
        assert port.read(0.5)[:2] == b"RB"
    finally:
        port.close()
        device.close()
    assert port.descriptor == -1


class FakeHandle:
    def __init__(self, library: "FakeHid") -> None:
        self.library = library
        self.path = b""
        self.nonblocking = False
        self.written: list[bytes] = []
        self.closed = False

    def open_path(self, path: bytes) -> None:
        if path not in [entry["path"] for entry in self.library.entries]:
            raise OSError("open failed")
        self.path = path

    def set_nonblocking(self, value: int) -> int:
        self.nonblocking = bool(value)
        return 0

    def write(self, data: bytes) -> int:
        self.written.append(bytes(data))
        return len(data) if self.library.writable else -1

    def read(self, size: int, timeout: int = 0) -> list[int]:
        self.library.timeouts.append(timeout)
        return list(self.library.pending.pop(0)) if self.library.pending else []

    def error(self) -> str:
        return "device gone"

    def close(self) -> None:
        self.closed = True


class FakeHid:
    def __init__(self) -> None:
        self.entries = [
            {"path": b"\\\\?\\HID#VID_1A86&PID_FE07&MI_01#keys", "usage_page": 0x01},
            {"path": b"\\\\?\\HID#VID_1A86&PID_FE07&MI_00#bar", "usage_page": 0xFF00},
        ]
        self.pending: list[bytes] = []
        self.timeouts: list[int] = []
        self.writable = True
        self.handles: list[FakeHandle] = []

    def enumerate(self, vendor: int, product: int) -> list[dict]:
        assert (vendor, product) == (0x1A86, 0xFE07)
        return self.entries

    def device(self) -> FakeHandle:
        handle = FakeHandle(self)
        self.handles.append(handle)
        return handle


def test_windows_ports_find_only_the_vendor_interface():
    ports = HidapiPorts(FakeHid())
    assert ports.candidates() == ["\\\\?\\HID#VID_1A86&PID_FE07&MI_00#bar"]


def test_windows_device_writes_reads_and_closes():
    library = FakeHid()
    ports = HidapiPorts(library)
    device = ports.open(ports.candidates()[0])
    handle = library.handles[-1]
    assert handle.nonblocking
    device.write(packets.report(packets.info(2)))
    assert len(handle.written[0]) == 65
    library.pending.append(reply(2))
    assert device.read(0.25)[:2] == b"RB" and library.timeouts[-1] == 250
    assert device.read(0) is None and library.timeouts[-1] == 0
    library.writable = False
    with pytest.raises(OSError):
        device.write(packets.report(packets.info(3)))
    device.close()
    device.close()
    assert handle.closed


def test_windows_ports_refuse_an_unknown_path():
    with pytest.raises(OSError):
        HidapiPorts(FakeHid()).open("\\\\?\\HID#missing")


async def test_transport_drives_a_windows_bar():
    library = FakeHid()
    bar = FakeBar()

    class Handle(FakeHandle):
        def write(self, data: bytes) -> int:
            bar.write(bytes(data))
            return len(data)

        def read(self, size: int, timeout: int = 0) -> list[int]:
            data = bar.read(timeout / 1000)
            return list(data) if data else []

    library.device = lambda: Handle(library)
    transport = UsbTransport(ports=HidapiPorts(library), command_gap=0.0, frame_gap=0.0)
    found = await transport.scan()
    assert [light.address for light in found] == ["\\\\?\\HID#VID_1A86&PID_FE07&MI_00#bar"]
    await transport.color(found[0].address, RED)
    assert bar.actions() == [packets.READ_INFO, packets.SECTION_LED]
    await transport.close()


async def test_a_cancelled_write_keeps_the_bar_locked_until_it_finishes():
    started = threading.Event()
    release = threading.Event()

    class Slow(FakeBar):
        def write(self, report: bytes) -> None:
            started.set()
            release.wait(1)
            super().write(report)

    bar = Slow()
    transport = UsbTransport(ports=FakePorts(bar), command_gap=0.0, frame_gap=0.0)
    task = asyncio.create_task(transport.color(PATH, RED))
    await asyncio.to_thread(started.wait, 1)
    task.cancel()
    await asyncio.sleep(0.01)
    assert transport.bars[PATH].lock.locked()
    release.set()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert not transport.bars[PATH].lock.locked() and len(bar.packets) == 1
    await transport.close()
