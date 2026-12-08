import asyncio
import json
import socket

import pytest

from light_adapters import Color
from light_adapters.govee import LanTransport


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


class FakeLight(asyncio.DatagramProtocol):
    def __init__(self, reply_port: int) -> None:
        self.reply_port = reply_port
        self.received: list[dict] = []
        self.transport: asyncio.DatagramTransport | None = None
        self.state = {"onOff": 1, "brightness": 40, "color": {"r": 0, "g": 0, "b": 0}, "colorTemInKelvin": 2700}

    def connection_made(self, transport) -> None:
        self.transport = transport

    def reply(self, message: dict) -> None:
        self.transport.sendto(json.dumps({"msg": message}).encode(), ("127.0.0.1", self.reply_port))

    def datagram_received(self, data: bytes, addr) -> None:
        message = json.loads(data)["msg"]
        self.received.append(message)
        if message["cmd"] == "scan":
            self.reply(
                {
                    "cmd": "scan",
                    "data": {
                        "ip": "127.0.0.1",
                        "device": "AA:BB:CC:DD:EE:FF:00:11",
                        "sku": "H619A",
                        "bleVersionSoft": "2.07.01",
                    },
                }
            )
        elif message["cmd"] == "devStatus":
            self.reply({"cmd": "devStatus", "data": self.state})


@pytest.fixture
async def pair():
    reply_port = free_port()
    device_port = free_port()
    loop = asyncio.get_running_loop()
    light = FakeLight(reply_port)
    device, _ = await loop.create_datagram_endpoint(lambda: light, local_addr=("127.0.0.1", device_port))
    transport = LanTransport(
        bind_address="127.0.0.1",
        reply_port=reply_port,
        command_port=device_port,
        scan_port=device_port,
        multicast_group="127.0.0.1",
        command_gap=0.01,
        frame_gap=0.0,
    )
    await transport.start()
    yield transport, light
    await transport.close()
    device.close()


async def test_scan_finds_the_light(pair):
    transport, _ = pair
    found = await transport.scan(timeout=0.3)
    assert len(found) == 1
    assert found[0].model == "H619A"
    assert found[0].device_id == "AA:BB:CC:DD:EE:FF:00:11"
    assert found[0].versions == {"bleVersionSoft": "2.07.01"}


async def test_status_parses_white_and_color(pair):
    transport, light = pair
    state = await transport.status("127.0.0.1", timeout=1.0)
    assert state.on and state.brightness == 40 and state.kelvin == 2700 and state.color is None
    light.state = {"onOff": 0, "brightness": 90, "color": {"r": 255, "g": 0, "b": 0}, "colorTemInKelvin": 0}
    state = await transport.status("127.0.0.1", timeout=1.0)
    assert not state.on and state.color == Color(255, 0, 0) and state.kelvin is None


async def test_commands_arrive_in_order(pair):
    transport, light = pair
    await transport.power("127.0.0.1", True)
    await transport.brightness("127.0.0.1", 70)
    await transport.color("127.0.0.1", Color(1, 2, 3))
    await transport.realtime("127.0.0.1", True)
    await transport.frame("127.0.0.1", [Color(9, 9, 9)] * 3)
    await asyncio.sleep(0.1)
    commands = [message["cmd"] for message in light.received]
    assert commands == ["turn", "brightness", "colorwc", "razer", "razer"]
    assert light.received[2]["data"]["color"] == {"r": 1, "g": 2, "b": 3}


async def test_status_times_out_quietly():
    transport = LanTransport(bind_address="127.0.0.1", reply_port=free_port(), command_port=free_port())
    await transport.start()
    try:
        assert await transport.status("127.0.0.1", timeout=0.2) is None
    finally:
        await transport.close()


async def test_segments_send_one_packet_per_color(pair):
    transport, light = pair
    red, green, blue = Color(255, 0, 0), Color(0, 255, 0), Color(0, 0, 255)
    await transport.segments("127.0.0.1", [red] * 5 + [green] * 5 + [blue] * 5)
    await asyncio.sleep(0.1)
    assert [message["cmd"] for message in light.received] == ["ptReal"]
    assert len(light.received[0]["data"]["command"]) == 3
