import asyncio
import json
import socket
import time
from collections.abc import Callable, Iterable, Sequence

from light_adapters.govee import packets
from light_adapters.models import Color, DiscoveredLight, LightState

MULTICAST_GROUP = "239.255.255.250"
SCAN_PORT = 4001
REPLY_PORT = 4002
COMMAND_PORT = 4003

Listener = Callable[[str, dict], None]


class LanProtocol(asyncio.DatagramProtocol):
    def __init__(self, owner: "LanTransport") -> None:
        self.owner = owner

    def datagram_received(self, data: bytes, addr: tuple[str, int]) -> None:
        try:
            message = json.loads(data.decode())["msg"]
        except (ValueError, KeyError, UnicodeDecodeError, TypeError):
            return
        if isinstance(message, dict):
            self.owner.handle(addr[0], message)

    def error_received(self, exc: Exception) -> None:
        return None


class LanTransport:
    def __init__(
        self,
        bind_address: str = "0.0.0.0",
        interface_address: str | None = None,
        command_gap: float = 0.12,
        frame_gap: float = 0.03,
        reply_port: int = REPLY_PORT,
        command_port: int = COMMAND_PORT,
        scan_port: int = SCAN_PORT,
        multicast_group: str = MULTICAST_GROUP,
    ) -> None:
        self.bind_address = bind_address
        self.interface_address = interface_address
        self.command_gap = command_gap
        self.frame_gap = frame_gap
        self.reply_port = reply_port
        self.command_port = command_port
        self.scan_port = scan_port
        self.multicast_group = multicast_group
        self.transport: asyncio.DatagramTransport | None = None
        self.locks: dict[str, asyncio.Lock] = {}
        self.last_sent: dict[str, float] = {}
        self.status_waiters: dict[str, list[asyncio.Future]] = {}
        self.scan_results: list[dict[str, DiscoveredLight]] = []
        self.listeners: list[Listener] = []

    async def start(self) -> None:
        if self.transport is not None:
            return
        loop = asyncio.get_running_loop()
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 2)
        if self.interface_address:
            sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF, socket.inet_aton(self.interface_address))
        sock.bind((self.bind_address, self.reply_port))
        sock.setblocking(False)
        transport, _ = await loop.create_datagram_endpoint(lambda: LanProtocol(self), sock=sock)
        self.transport = transport

    async def close(self) -> None:
        if self.transport is not None:
            self.transport.close()
            self.transport = None

    def add_listener(self, listener: Listener) -> None:
        self.listeners.append(listener)

    def handle(self, address: str, message: dict) -> None:
        command = message.get("cmd")
        data = message.get("data") or {}
        if command == "scan" and isinstance(data, dict) and data.get("device"):
            light = DiscoveredLight(
                device_id=str(data["device"]),
                model=str(data.get("sku", "")),
                address=str(data.get("ip") or address),
                versions={
                    key: str(value)
                    for key, value in data.items()
                    if key in ("bleVersionHard", "bleVersionSoft", "wifiVersionHard", "wifiVersionSoft")
                },
            )
            for results in self.scan_results:
                results[light.device_id] = light
        elif command == "devStatus" and isinstance(data, dict):
            state = parse_status(data)
            for waiter in self.status_waiters.pop(address, []):
                if not waiter.done():
                    waiter.set_result(state)
        for listener in self.listeners:
            listener(address, message)

    def send_raw(self, address: str, port: int, payload: dict) -> None:
        if self.transport is None:
            raise RuntimeError("transport not started")
        self.transport.sendto(json.dumps({"msg": payload}, separators=(",", ":")).encode(), (address, port))

    async def send(self, address: str, command: str, data: dict, frame: bool = False) -> None:
        lock = self.locks.setdefault(address, asyncio.Lock())
        async with lock:
            gap = self.frame_gap if frame else self.command_gap
            wait = self.last_sent.get(address, 0.0) + gap - time.monotonic()
            if wait > 0:
                await asyncio.sleep(wait)
            self.send_raw(address, self.command_port, {"cmd": command, "data": data})
            self.last_sent[address] = time.monotonic()

    async def scan(self, timeout: float = 3.0, targets: Iterable[str] = ()) -> list[DiscoveredLight]:
        results: dict[str, DiscoveredLight] = {}
        self.scan_results.append(results)
        request = {"cmd": "scan", "data": {"account_topic": "reserve"}}
        try:
            rounds = 3
            for _ in range(rounds):
                self.send_raw(self.multicast_group, self.scan_port, request)
                for target in targets:
                    self.send_raw(target, self.scan_port, request)
                await asyncio.sleep(timeout / rounds)
        finally:
            self.scan_results.remove(results)
        return sorted(results.values(), key=lambda light: light.device_id)

    async def status(self, address: str, timeout: float = 1.5) -> LightState | None:
        waiter = asyncio.get_running_loop().create_future()
        self.status_waiters.setdefault(address, []).append(waiter)
        await self.send(address, "devStatus", {})
        try:
            return await asyncio.wait_for(waiter, timeout)
        except TimeoutError:
            waiters = self.status_waiters.get(address, [])
            if waiter in waiters:
                waiters.remove(waiter)
            return None

    async def power(self, address: str, on: bool) -> None:
        await self.send(address, "turn", {"value": 1 if on else 0})

    async def brightness(self, address: str, percent: int) -> None:
        await self.send(address, "brightness", {"value": max(1, min(100, percent))})

    async def color(self, address: str, color: Color, frame: bool = False) -> None:
        await self.send(
            address,
            "colorwc",
            {"color": {"r": color.r, "g": color.g, "b": color.b}, "colorTemInKelvin": 0},
            frame=frame,
        )

    async def kelvin(self, address: str, kelvin: int) -> None:
        await self.send(address, "colorwc", {"color": {"r": 0, "g": 0, "b": 0}, "colorTemInKelvin": kelvin})

    async def pt_real(self, address: str, commands: Sequence[bytes]) -> None:
        await self.send(address, "ptReal", {"command": [packets.encode(command) for command in commands]})

    async def segments(self, address: str, colors: Sequence[Color]) -> None:
        groups: dict[Color, list[int]] = {}
        for index, color in enumerate(colors):
            groups.setdefault(color, []).append(index)
        commands = [packets.segment_color(color, indexes) for color, indexes in groups.items()]
        for start in range(0, len(commands), 8):
            await self.pt_real(address, commands[start : start + 8])

    async def realtime(self, address: str, on: bool) -> None:
        await self.send(address, "razer", {"pt": packets.encode(packets.realtime_mode(on))})

    async def frame(self, address: str, colors: Sequence[Color], blend: bool = False) -> None:
        await self.send(address, "razer", {"pt": packets.encode(packets.realtime_frame(colors, blend))}, frame=True)


def parse_status(data: dict) -> LightState:
    raw = data.get("color") or {}
    kelvin = int(data.get("colorTemInKelvin") or 0)
    color = None
    if not kelvin and isinstance(raw, dict):
        color = Color.clamped(raw.get("r", 0), raw.get("g", 0), raw.get("b", 0))
    return LightState(
        on=bool(data.get("onOff")),
        brightness=int(data.get("brightness") or 0),
        color=color,
        kelvin=kelvin or None,
    )
