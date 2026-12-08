import math
from dataclasses import dataclass

from app.modules.sync.schemas import FrameSides, LightSync

MAX_SIDE = 128
LINEAR = [index / 255 / 12.92 if index <= 10 else ((index / 255 + 0.055) / 1.055) ** 2.4 for index in range(256)]
BAR_LEVEL = 20
BAR_SHARE = 0.4
FLOOR = 0.0015

Box = tuple[int, int, int, int]
Rgb = tuple[float, float, float]


@dataclass(frozen=True)
class Image:
    width: int
    height: int
    data: bytes

    @classmethod
    def parse(cls, payload: bytes) -> "Image":
        if len(payload) < 4:
            raise ValueError("frame header missing")
        width = int.from_bytes(payload[0:2], "big")
        height = int.from_bytes(payload[2:4], "big")
        if not (1 <= width <= MAX_SIDE and 1 <= height <= MAX_SIDE):
            raise ValueError("frame size out of range")
        if len(payload) != 4 + width * height * 3:
            raise ValueError("frame length does not match its size")
        return cls(width, height, bytes(payload[4:]))

    def full(self) -> Box:
        return (0, 0, self.width, self.height)


def encode_frame(width: int, height: int, data: bytes) -> bytes:
    return width.to_bytes(2, "big") + height.to_bytes(2, "big") + data


def linearize(image: Image) -> list[float]:
    table = LINEAR
    return [table[value] for value in image.data]


def average(linear: list[float], width: int, box: Box) -> Rgb:
    x0, y0, x1, y1 = box
    red = green = blue = 0.0
    for y in range(y0, y1):
        row = (y * width + x0) * 3
        end = (y * width + x1) * 3
        red += sum(linear[row:end:3])
        green += sum(linear[row + 1 : end : 3])
        blue += sum(linear[row + 2 : end : 3])
    count = max(1, (x1 - x0) * (y1 - y0))
    return (red / count, green / count, blue / count)


def bright(image: Image, index: int) -> bool:
    data = image.data
    offset = index * 3
    return data[offset] > BAR_LEVEL or data[offset + 1] > BAR_LEVEL or data[offset + 2] > BAR_LEVEL


def dark_row(image: Image, y: int, x0: int, x1: int) -> bool:
    allowed = (x1 - x0) // 40
    lit = sum(1 for x in range(x0, x1) if bright(image, y * image.width + x))
    return lit <= allowed


def dark_column(image: Image, x: int, y0: int, y1: int) -> bool:
    allowed = (y1 - y0) // 40
    lit = sum(1 for y in range(y0, y1) if bright(image, y * image.width + x))
    return lit <= allowed


def bars(image: Image) -> Box | None:
    width, height = image.width, image.height
    limit_y = int(height * BAR_SHARE)
    limit_x = int(width * BAR_SHARE)
    top = 0
    while top < limit_y and dark_row(image, top, 0, width):
        top += 1
    bottom = 0
    while bottom < limit_y and dark_row(image, height - 1 - bottom, 0, width):
        bottom += 1
    if top >= limit_y or bottom >= limit_y:
        return None
    left = 0
    while left < limit_x and dark_column(image, left, top, height - bottom):
        left += 1
    right = 0
    while right < limit_x and dark_column(image, width - 1 - right, top, height - bottom):
        right += 1
    if left >= limit_x or right >= limit_x:
        return None
    if abs(top - bottom) > max(1, round(height * 0.04)) or abs(left - right) > max(1, round(width * 0.04)):
        return None
    vertical = min(top, bottom)
    horizontal = min(left, right)
    return (horizontal, vertical, width - horizontal, height - vertical)


def contains(outer: Box, inner: Box) -> bool:
    return outer[0] <= inner[0] and outer[1] <= inner[1] and outer[2] >= inner[2] and outer[3] >= inner[3]


class BarTracker:
    def __init__(self, appear: float = 2.0, vanish: float = 0.5) -> None:
        self.appear = appear
        self.vanish = vanish
        self.box: Box | None = None
        self.size: tuple[int, int] | None = None
        self.candidate: Box | None = None
        self.since = 0.0

    def update(self, image: Image, now: float) -> Box:
        if self.size != (image.width, image.height) or self.box is None:
            self.size = (image.width, image.height)
            self.box = image.full()
            self.candidate = None
        detected = bars(image)
        if detected is None or detected == self.box:
            self.candidate = None
            return self.box
        if detected != self.candidate:
            self.candidate = detected
            self.since = now
        wait = self.vanish if contains(detected, self.box) else self.appear
        if now - self.since >= wait:
            self.box = detected
            self.candidate = None
        return self.box


def split(start: int, end: int, parts: int) -> list[tuple[int, int]]:
    span = end - start
    edges = []
    for index in range(parts):
        low = start + round(span * index / parts)
        high = start + round(span * (index + 1) / parts)
        if high <= low:
            high = min(end, low + 1)
            low = high - 1
        edges.append((low, high))
    return edges


def band(start: int, end: int, depth: float, edge: str) -> tuple[int, int]:
    if edge == "full":
        return (start, end)
    size = max(1, round((end - start) * depth))
    if edge == "top":
        return (start, start + size)
    return (end - size, end)


def sides(count: int, box: Box) -> FrameSides:
    width = box[2] - box[0]
    height = box[3] - box[1]
    vertical = round(count * height / (2 * height + width))
    return FrameSides(left=vertical, top=count - 2 * vertical, right=vertical)


def regions(setup: LightSync, count: int, box: Box) -> list[Box]:
    x0, y0, x1, y1 = box
    if setup.layout == "average":
        result = [box] * count
    elif setup.layout == "frame":
        counts = setup.frame if setup.frame is not None and setup.frame.total() == count else sides(count, box)
        thickness = max(1, round(setup.depth * min(x1 - x0, y1 - y0)))
        result = []
        for low, high in reversed(split(y0, y1, counts.left)):
            result.append((x0, low, x0 + thickness, high))
        for low, high in split(x0, x1, counts.top):
            result.append((low, y0, high, y0 + thickness))
        for low, high in split(y0, y1, counts.right):
            result.append((x1 - thickness, low, x1, high))
        for low, high in reversed(split(x0, x1, counts.bottom)):
            result.append((low, y1 - thickness, high, y1))
    else:
        top, bottom = band(y0, y1, setup.depth, setup.edge)
        result = [(low, top, high, bottom) for low, high in split(x0, x1, count)]
    return list(reversed(result)) if setup.reverse else result


def luminance(rgb: Rgb) -> float:
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]


def adjust(rgb: Rgb, saturation: float) -> Rgb:
    level = luminance(rgb)
    if level < FLOOR:
        return (0.0, 0.0, 0.0)
    red, green, blue = (max(0.0, level + (channel - level) * saturation) for channel in rgb)
    peak = max(red, green, blue)
    if peak > 1.0:
        red, green, blue = red / peak, green / peak, blue / peak
    return (red, green, blue)


def distance(first: Rgb, second: Rgb) -> float:
    return math.sqrt(sum((a - b) ** 2 for a, b in zip(first, second)))


def level(value: float) -> float:
    if value <= 0.0:
        return 0.0
    if value >= 1.0:
        return 255.0
    if value <= 0.0031308:
        return value * 12.92 * 255
    return (1.055 * value ** (1 / 2.4) - 0.055) * 255


def encode(value: float) -> int:
    return round(level(value))


def steady(rgb: Rgb, last: tuple[int, int, int] | None, tolerance: float = 0.75) -> tuple[int, int, int]:
    levels = [level(channel) for channel in rgb]
    if last is not None and all(abs(value - previous) < tolerance for value, previous in zip(levels, last)):
        return last
    return (round(levels[0]), round(levels[1]), round(levels[2]))


def blur(colors: list[Rgb]) -> list[Rgb]:
    if len(colors) < 3:
        return colors
    result = []
    for index, middle in enumerate(colors):
        before = colors[index - 1] if index > 0 else None
        after = colors[index + 1] if index + 1 < len(colors) else None
        weight = 0.5
        total = [channel * 0.5 for channel in middle]
        for neighbour in (before, after):
            if neighbour is not None:
                weight += 0.25
                total = [value + channel * 0.25 for value, channel in zip(total, neighbour)]
        result.append((total[0] / weight, total[1] / weight, total[2] / weight))
    return result


def moved(previous: list[Rgb], current: list[Rgb], threshold: float = 0.15) -> float:
    if not previous or len(previous) != len(current):
        return 0.0
    changed = sum(1 for old, new in zip(previous, current) if distance(old, new) > threshold)
    return changed / len(current)
