from collections.abc import Sequence
from dataclasses import dataclass

from light_adapters.models import Color

REPORT_SIZE = 64
SECTION_LIMIT = 11
TO_END = 254

SYNC_SCREEN = 0x80
READ_INFO = 0x82
SECTION_LED = 0x86
BRIGHTNESS = 0x87
TURN_OFF = 0x97

Section = tuple[int, int, Color]


@dataclass(frozen=True, slots=True)
class DeviceInfo:
    uuid: str
    leds: int
    brightness: int
    firmware: str


class Counter:
    def __init__(self) -> None:
        self.value = 0

    def next(self) -> int:
        self.value = self.value % 254 + 1
        return self.value


def checksum(data: bytes | bytearray) -> int:
    return sum(data) % 256


def command(sequence: int, action: int, payload: bytes = b"") -> bytes:
    body = bytearray(b"RB")
    body += bytes([len(payload) + 6, sequence, action])
    body += payload
    body.append(checksum(body))
    return bytes(body)


def stream(sequence: int, payload: bytes) -> bytes:
    body = bytearray(b"SC")
    body += (len(payload) + 7).to_bytes(2, "big")
    body += bytes([sequence, SYNC_SCREEN])
    body += payload
    body.append(checksum(body))
    return bytes(body)


def report(packet: bytes) -> bytes:
    if len(packet) > REPORT_SIZE:
        raise ValueError("a packet must fit in one 64 byte report")
    return b"\x00" + packet.ljust(REPORT_SIZE, b"\x00")


def level(percent: int) -> int:
    return round(max(0, min(100, percent)) * 255 / 100)


def percent(value: int) -> int:
    return round(max(0, min(255, value)) * 100 / 255)


def sections(colors: Sequence[Color], leds: int) -> list[Section]:
    if not colors:
        raise ValueError("expected at least one color")
    if leds <= 0:
        return [(1, TO_END, colors[0])]
    result: list[Section] = []
    count = len(colors)
    for index in range(min(leds, TO_END - 1)):
        color = colors[index * count // leds]
        led = index + 1
        if result and result[-1][2] == color:
            result[-1] = (result[-1][0], led, color)
        else:
            result.append((led, led, color))
    return result


def fitted(colors: Sequence[Color], leds: int) -> list[Section]:
    items = sections(colors, leds)
    zones = len(colors)
    while len(items) > SECTION_LIMIT and zones > 1:
        zones = min(zones - 1, SECTION_LIMIT)
        items = sections([colors[index * len(colors) // zones] for index in range(zones)], leds)
    return items


def encode(items: Sequence[Section]) -> bytes:
    return b"".join(bytes([start, color.r, color.g, color.b, end]) for start, end, color in items)


def info(sequence: int) -> bytes:
    return command(sequence, READ_INFO)


def turn_off(sequence: int) -> bytes:
    return command(sequence, TURN_OFF)


def brightness(sequence: int, percent_value: int) -> bytes:
    return command(sequence, BRIGHTNESS, bytes([level(percent_value)]))


def paint(sequence: int, colors: Sequence[Color], leds: int) -> bytes:
    return command(sequence, SECTION_LED, encode(fitted(colors, leds)))


def solid(sequence: int, color: Color) -> bytes:
    return command(sequence, SECTION_LED, encode([(1, TO_END, color)]))


def frames(counter: Counter, colors: Sequence[Color], leds: int) -> list[bytes]:
    items = sections(colors, leds)
    return [
        stream(counter.next(), encode(items[start : start + SECTION_LIMIT]))
        for start in range(0, len(items), SECTION_LIMIT)
    ]


def parse_info(reply: bytes) -> DeviceInfo | None:
    if len(reply) < 24 or reply[:2] != b"RB" or reply[4] != READ_INFO:
        return None
    return DeviceInfo(
        uuid=reply[12:20].hex(),
        leds=reply[11],
        brightness=percent(reply[20]),
        firmware=".".join(str(part) for part in reply[21:24]),
    )
