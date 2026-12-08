import base64
from collections.abc import Iterable, Sequence
from math import log

from light_adapters.models import Color

PACKET_SIZE = 20


def checksum(data: Iterable[int]) -> int:
    value = 0
    for byte in data:
        value ^= byte
    return value


def ble_packet(*payload: int) -> bytes:
    if len(payload) > PACKET_SIZE - 1:
        raise ValueError("payload longer than 19 bytes")
    body = list(payload) + [0] * (PACKET_SIZE - 1 - len(payload))
    return bytes(body + [checksum(body)])


def encode(packet: bytes) -> str:
    return base64.b64encode(packet).decode()


def segment_mask(segments: Iterable[int]) -> tuple[int, int]:
    mask = 0
    for index in segments:
        if index < 0 or index > 15:
            raise ValueError(f"segment {index} out of range")
        mask |= 1 << index
    return mask & 0xFF, (mask >> 8) & 0xFF


def power(on: bool) -> bytes:
    return ble_packet(0x33, 0x01, 0x01 if on else 0x00)


def brightness(percent: int) -> bytes:
    return ble_packet(0x33, 0x04, max(0, min(100, percent)))


def segment_color(color: Color, segments: Iterable[int]) -> bytes:
    low, high = segment_mask(segments)
    return ble_packet(0x33, 0x05, 0x15, 0x01, color.r, color.g, color.b, 0, 0, 0, 0, 0, low, high)


def segment_white(kelvin: int, segments: Iterable[int]) -> bytes:
    low, high = segment_mask(segments)
    white = kelvin_to_rgb(kelvin)
    return ble_packet(
        0x33,
        0x05,
        0x15,
        0x01,
        0xFF,
        0xFF,
        0xFF,
        (kelvin >> 8) & 0xFF,
        kelvin & 0xFF,
        white.r,
        white.g,
        white.b,
        low,
        high,
    )


def segment_brightness(percent: int, segments: Iterable[int]) -> bytes:
    low, high = segment_mask(segments)
    return ble_packet(0x33, 0x05, 0x15, 0x02, max(0, min(100, percent)), low, high)


def scene(code: int) -> bytes:
    return ble_packet(0x33, 0x05, 0x04, code & 0xFF, (code >> 8) & 0xFF)


def scene_parameters(parameter: str) -> list[bytes]:
    raw = base64.b64decode(parameter)
    stream = [0xA3, 0x00, 0x01, 0x00, 0x02]
    index = 0
    marker = 1
    for byte in raw:
        if len(stream) % (PACKET_SIZE - 1) == 0:
            index += 1
            stream.append(0xA3)
            marker = len(stream)
            stream.append(index)
        stream.append(byte)
    stream[marker] = 0xFF
    stream[3] = index + 1
    step = PACKET_SIZE - 1
    return [ble_packet(*stream[offset : offset + step]) for offset in range(0, len(stream), step)]


MUSIC_EFFECTS = {
    0x05: "Energic",
    0x03: "Rhythm",
    0x04: "Spectrum",
    0x06: "Rolling",
    0x31: "Shiny",
    0x32: "Separation",
    0x33: "Hopping",
    0x34: "Piano keys",
    0x35: "Fountain",
    0x37: "Day and night",
}


def music(effect: int, sensitivity: int) -> bytes:
    return ble_packet(0x33, 0x05, 0x13, effect & 0xFF, max(0, min(100, sensitivity)))


def gradient(on: bool) -> bytes:
    return ble_packet(0x33, 0x14, 0x01 if on else 0x00)


def realtime_mode(on: bool) -> bytes:
    head = [0xBB, 0x00, 0x01, 0xB1, 0x01 if on else 0x00]
    return bytes(head + [checksum(head)])


def realtime_frame(colors: Sequence[Color], blend: bool = False) -> bytes:
    if not colors or len(colors) > 80:
        raise ValueError("a frame holds 1 to 80 colors")
    body = [0xBB, 0x00, 2 + 3 * len(colors), 0xB0, 0x01 if blend else 0x00, len(colors)]
    for color in colors:
        body += [color.r, color.g, color.b]
    return bytes(body + [checksum(body)])


def kelvin_to_rgb(kelvin: int) -> Color:
    temperature = max(1000, min(40000, kelvin)) / 100
    if temperature <= 66:
        red = 255.0
        green = 99.4708025861 * log(temperature) - 161.1195681661
        blue = 0.0 if temperature <= 19 else 138.5177312231 * log(temperature - 10) - 305.0447927307
    else:
        red = 329.698727446 * (temperature - 60) ** -0.1332047592
        green = 288.1221695283 * (temperature - 60) ** -0.0755148492
        blue = 255.0
    return Color.clamped(red, green, blue)
