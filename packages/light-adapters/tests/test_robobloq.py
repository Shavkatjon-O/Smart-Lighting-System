import asyncio
import os
import socket

import pytest

from light_adapters import Color
from light_adapters.catalog import describe
from light_adapters.robobloq import UsbTransport, packets
from light_adapters.transports import Transports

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
        host, device = socket.socketpair(socket.AF_UNIX, socket.SOCK_SEQPACKET)
        self.host = host.detach()
        os.set_blocking(self.host, False)
        self.device = device
        self.device.setblocking(False)
        self.packets: list[bytes] = []
        self.task: asyncio.Task | None = None

    async def run(self) -> None:
        loop = asyncio.get_running_loop()
        while True:
            data = await loop.sock_recv(self.device, 128)
            if not data:
                return
            assert len(data) == 65 and data[0] == 0
            report = data[1:]
            size = int.from_bytes(report[2:4], "big") if report[:2] == b"SC" else report[2]
            packet = report[:size]
            self.packets.append(packet)
            if packet[:2] == b"RB" and packet[4] == packets.READ_INFO:
                await loop.sock_sendall(self.device, reply(packet[3]))

    def actions(self) -> list[int]:
        return [packet[5] if packet[:2] == b"SC" else packet[4] for packet in self.packets]


class Wired(UsbTransport):
    def __init__(self, bar: FakeBar) -> None:
        super().__init__(devices=(), command_gap=0.0, frame_gap=0.0, revert_delay=0.02)
        self.fake = bar

    def candidates(self) -> list[str]:
        return [PATH]

    def connect(self, path: str) -> int:
        return self.fake.host


@pytest.fixture
async def wired():
    bar = FakeBar()
    bar.task = asyncio.create_task(bar.run())
    transport = Wired(bar)
    yield transport, bar
    await transport.close()
    bar.task.cancel()
    bar.device.close()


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
    await asyncio.sleep(0.05)
    assert bar.actions() == [packets.SECTION_LED, packets.TURN_OFF, packets.SECTION_LED]
    assert bar.packets[0][5:10] == bytes([1, 255, 0, 0, packets.TO_END])
    assert bar.packets[-1][5:10] == bytes([1, 255, 0, 0, packets.TO_END])


async def test_brightness_turns_an_off_bar_on_first(wired):
    transport, bar = wired
    await transport.power(PATH, False)
    await transport.brightness(PATH, 100)
    await asyncio.sleep(0.05)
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
