import json
import struct
import urllib.parse
from dataclasses import dataclass

MAX_WIDTH = 128
MAX_HEIGHT = 64
MAX_FPS = 60

DEFAULT_WIDTH = 64
DEFAULT_FPS = 30

HEADER = struct.Struct(">HH")


@dataclass(frozen=True)
class CaptureOrder:
    on: bool
    width: int = DEFAULT_WIDTH
    fps: int = DEFAULT_FPS


@dataclass(frozen=True)
class Frame:
    width: int
    height: int
    rgb: bytes

    def payload(self) -> bytes:
        return encode_header(self.width, self.height) + self.rgb


class ProtocolError(ValueError):
    pass


def encode_header(width: int, height: int) -> bytes:
    if not 1 <= width <= MAX_WIDTH or not 1 <= height <= MAX_WIDTH:
        raise ProtocolError(f"frame size {width}x{height} is outside 1 to {MAX_WIDTH}")
    return HEADER.pack(width, height)


def decode_header(data: bytes) -> tuple[int, int]:
    if len(data) < HEADER.size:
        raise ProtocolError("frame is shorter than its header")
    return HEADER.unpack_from(data)


def frame_payload(width: int, height: int, rgb: bytes) -> bytes:
    if len(rgb) != width * height * 3:
        raise ProtocolError(f"frame of {width}x{height} needs {width * height * 3} bytes, got {len(rgb)}")
    return encode_header(width, height) + rgb


def clamp(value: int, low: int, high: int) -> int:
    return max(low, min(high, value))


def whole_number(value: object, default: int) -> int:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return default
    return int(round(value))


def parse_server_message(text: str) -> CaptureOrder | None:
    try:
        message = json.loads(text)
    except ValueError as error:
        raise ProtocolError(f"message is not JSON: {error}") from error
    if not isinstance(message, dict) or message.get("type") != "capture":
        return None
    if message.get("on") is not True:
        return CaptureOrder(on=False)
    width = clamp(whole_number(message.get("width"), DEFAULT_WIDTH), 1, MAX_WIDTH)
    fps = clamp(whole_number(message.get("fps"), DEFAULT_FPS), 1, MAX_FPS)
    return CaptureOrder(on=True, width=width, fps=fps)


def hello_message(screen_width: int, screen_height: int) -> str:
    return json.dumps({"type": "hello", "screen": {"width": screen_width, "height": screen_height}})


def frame_size(requested_width: int, screen_width: int, screen_height: int) -> tuple[int, int]:
    width = clamp(requested_width, 1, min(MAX_WIDTH, max(1, screen_width)))
    height = max(1, min(MAX_HEIGHT, round(width * screen_height / screen_width)))
    return width, height


def pack_rows(data: bytes, width: int, height: int, stride: int, offset: int = 0) -> bytes:
    row = width * 3
    if stride < row:
        raise ProtocolError(f"stride {stride} is shorter than a row of {row} bytes")
    needed = offset + stride * (height - 1) + row
    if len(data) < needed:
        raise ProtocolError(f"buffer of {len(data)} bytes is shorter than the {needed} bytes of the image")
    view = memoryview(data)
    if stride == row:
        return bytes(view[offset : offset + row * height])
    return b"".join(view[offset + y * stride : offset + y * stride + row] for y in range(height))


def average_color(rgb: bytes) -> tuple[int, int, int]:
    pixels = len(rgb) // 3
    if pixels == 0:
        return (0, 0, 0)
    return tuple(round(sum(rgb[channel::3]) / pixels) for channel in range(3))


def hex_color(color: tuple[int, int, int]) -> str:
    return "#{:02x}{:02x}{:02x}".format(*color)


def source_url(server: str, name: str) -> str:
    parts = urllib.parse.urlsplit(server)
    scheme = "wss" if parts.scheme == "https" else "ws"
    query = urllib.parse.urlencode({"name": name, "kind": "agent"})
    return urllib.parse.urlunsplit((scheme, parts.netloc, f"{parts.path.rstrip('/')}/api/sync/source", query, ""))
