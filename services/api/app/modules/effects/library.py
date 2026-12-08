import colorsys
import math
from collections.abc import Callable
from dataclasses import dataclass, field

from light_adapters import BLACK, Color

Params = dict[str, object]
Renderer = Callable[[float, int, Params], list[Color]]


@dataclass(frozen=True)
class Parameter:
    key: str
    label: str
    kind: str
    default: object
    minimum: float | None = None
    maximum: float | None = None
    step: float | None = None

    def as_dict(self) -> dict[str, object]:
        return {
            "key": self.key,
            "label": self.label,
            "kind": self.kind,
            "default": self.default,
            "minimum": self.minimum,
            "maximum": self.maximum,
            "step": self.step,
        }


@dataclass(frozen=True)
class Effect:
    name: str
    title: str
    description: str
    category: str
    render: Renderer
    parameters: tuple[Parameter, ...] = field(default_factory=tuple)
    finite: bool = False
    tail: float = 0.0
    finish: str = "hold"

    def defaults(self) -> Params:
        return {parameter.key: parameter.default for parameter in self.parameters}

    def resolve(self, params: Params | None) -> Params:
        values = self.defaults()
        for parameter in self.parameters:
            if params is None or parameter.key not in params:
                continue
            value = params[parameter.key]
            if parameter.kind == "number":
                number = float(value)
                if parameter.minimum is not None:
                    number = max(parameter.minimum, number)
                if parameter.maximum is not None:
                    number = min(parameter.maximum, number)
                values[parameter.key] = number
            elif parameter.kind == "color":
                values[parameter.key] = Color.from_hex(str(value)).hex()
            elif parameter.kind == "colors":
                items = [Color.from_hex(str(item)).hex() for item in list(value)][:8]
                values[parameter.key] = items or parameter.default
        return values

    def duration(self, params: Params) -> float | None:
        if not self.finite:
            return None
        return float(params.get("minutes", 0)) * 60 + self.tail

    def as_dict(self) -> dict[str, object]:
        return {
            "name": self.name,
            "title": self.title,
            "description": self.description,
            "category": self.category,
            "finite": self.finite,
            "finish": self.finish,
            "parameters": [parameter.as_dict() for parameter in self.parameters],
        }


def hsv(hue: float, saturation: float = 1.0, value: float = 1.0) -> Color:
    r, g, b = colorsys.hsv_to_rgb(hue % 1.0, saturation, value)
    return Color.clamped(r * 255, g * 255, b * 255)


def color(params: Params, key: str) -> Color:
    return Color.from_hex(str(params[key]))


def palette(params: Params, key: str) -> list[Color]:
    return [Color.from_hex(str(item)) for item in list(params[key])]


def lattice(seed: int) -> float:
    value = (seed * 374761393 + 668265263) & 0xFFFFFFFF
    value = ((value ^ (value >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((value ^ (value >> 16)) & 0xFFFF) / 0xFFFF


def noise(channel: int, time: float) -> float:
    base = math.floor(time)
    fraction = time - base
    smooth = fraction * fraction * (3 - 2 * fraction)
    first = lattice(channel * 7919 + int(base))
    second = lattice(channel * 7919 + int(base) + 1)
    return first + (second - first) * smooth


def along(colors: list[Color], position: float) -> Color:
    if len(colors) == 1:
        return colors[0]
    position = position % 1.0 * len(colors)
    index = int(position)
    return colors[index % len(colors)].mix(colors[(index + 1) % len(colors)], position - index)


def number(params: Params, key: str) -> float:
    return float(params[key])


def rainbow(t: float, n: int, p: Params) -> list[Color]:
    offset = t * number(p, "speed") / 10
    spread = number(p, "spread")
    return [hsv(offset + i / max(n, 1) * spread) for i in range(n)]


def cycle(t: float, n: int, p: Params) -> list[Color]:
    return [hsv(t * number(p, "speed") / 30)] * n


def breathe(t: float, n: int, p: Params) -> list[Color]:
    period = number(p, "period")
    level = 0.06 + 0.94 * (0.5 - 0.5 * math.cos(2 * math.pi * t / period))
    return [color(p, "color").scaled(level)] * n


def candle(t: float, n: int, p: Params) -> list[Color]:
    base = color(p, "color")
    depth = number(p, "flicker")
    frames = []
    for i in range(n):
        level = 1 - depth * (0.6 * noise(i // 3, t * 6) + 0.4 * noise(100 + i, t * 13))
        frames.append(base.scaled(max(0.05, level)))
    return frames


def fire(t: float, n: int, p: Params) -> list[Color]:
    stops = [Color(20, 0, 0), Color(200, 20, 0), Color(255, 90, 0), Color(255, 180, 20), Color(255, 230, 120)]
    frames = []
    for i in range(n):
        height = i / max(n - 1, 1)
        heat = 0.55 * noise(i, t * number(p, "speed") * 4) + 0.45 * noise(50 + i, t * 9)
        heat = max(0.0, min(1.0, heat * (1.2 - 0.5 * height)))
        frames.append(along(stops, heat * (len(stops) - 1) / len(stops)))
    return frames


def police(t: float, n: int, p: Params) -> list[Color]:
    phase = int(t * number(p, "rate")) % 4
    half = n // 2
    red, blue = Color(255, 0, 0), Color(0, 40, 255)
    if phase in (0, 1):
        on = phase == 0
        return [red if on else BLACK] * half + [BLACK] * (n - half)
    on = phase == 2
    return [BLACK] * half + [blue if on else BLACK] * (n - half)


def scanner(t: float, n: int, p: Params) -> list[Color]:
    head = (math.sin(t * number(p, "speed")) + 1) / 2 * (n - 1)
    width = number(p, "width")
    base = color(p, "color")
    return [base.scaled(max(0.0, 1 - abs(i - head) / width)) for i in range(n)]


def chase(t: float, n: int, p: Params) -> list[Color]:
    colors = palette(p, "colors")
    step = int(t * number(p, "speed"))
    gap = int(number(p, "gap"))
    span = gap + 1
    frames = []
    for i in range(n):
        if (i + step) % span == 0:
            frames.append(colors[((i + step) // span) % len(colors)])
        else:
            frames.append(BLACK)
    return frames


def waves(t: float, n: int, p: Params) -> list[Color]:
    colors = palette(p, "colors")
    speed = number(p, "speed")
    frames = []
    for i in range(n):
        x = i / max(n, 1)
        position = (
            0.5
            + 0.35 * math.sin(2 * math.pi * (x * 1.3 + t * speed / 20))
            + 0.15 * math.sin(2 * math.pi * (x * 3.1 - t * speed / 13))
        )
        level = 0.55 + 0.45 * math.sin(2 * math.pi * (x * 2.2 + t * speed / 17))
        frames.append(along(colors, position).scaled(level))
    return frames


def sunrise(t: float, n: int, p: Params) -> list[Color]:
    total = max(number(p, "minutes") * 60, 1)
    progress = min(1.0, t / total)
    stops = [
        Color(0, 0, 0),
        Color(60, 0, 0),
        Color(180, 30, 0),
        Color(255, 110, 20),
        Color(255, 190, 110),
        Color(255, 235, 205),
    ]
    frames = []
    for i in range(n):
        lead = min(1.0, progress * (1.0 + 0.25 * (1 - abs(i - (n - 1) / 2) / max((n - 1) / 2, 1))))
        frames.append(along(stops, lead * (len(stops) - 1) / len(stops)))
    return frames


def strobe(t: float, n: int, p: Params) -> list[Color]:
    on = (t * number(p, "rate")) % 1 < 0.5
    return [color(p, "color") if on else BLACK] * n


def heartbeat(t: float, n: int, p: Params) -> list[Color]:
    beat = (t * number(p, "bpm") / 60) % 1
    level = max(math.exp(-((beat - 0.08) ** 2) / 0.002), 0.7 * math.exp(-((beat - 0.28) ** 2) / 0.002))
    return [color(p, "color").scaled(0.08 + 0.92 * level)] * n


def twinkle(t: float, n: int, p: Params) -> list[Color]:
    base = color(p, "background")
    spark = color(p, "color")
    density = number(p, "density")
    frames = []
    for i in range(n):
        value = noise(i * 31 + 7, t * 1.7)
        level = max(0.0, (value - (1 - density)) / max(density, 0.01))
        frames.append(base.mix(spark, level))
    return frames


def gradient(t: float, n: int, p: Params) -> list[Color]:
    colors = palette(p, "colors")
    shift = t * number(p, "speed") / 30
    return [along(colors, i / max(n, 1) + shift) for i in range(n)]


def meteor(t: float, n: int, p: Params) -> list[Color]:
    base = color(p, "color")
    tail = number(p, "tail")
    span = n + tail
    head = (t * number(p, "speed")) % span
    frames = []
    for i in range(n):
        distance = head - i
        level = 1 - distance / tail if 0 <= distance <= tail else 0.0
        frames.append(base.scaled(level**1.6))
    return frames


def progress(t: float, n: int, p: Params) -> list[Color]:
    total = max(number(p, "minutes") * 60, 1)
    done = min(1.0, t / total)
    if done >= 1.0:
        on = (t - total) % 1 < 0.5
        return [color(p, "finished") if on else BLACK] * n
    fill = done * n
    active = color(p, "color") if done < 0.85 else color(p, "color").mix(color(p, "finished"), (done - 0.85) / 0.15)
    frames = []
    for i in range(n):
        if i + 1 <= fill:
            frames.append(active)
        elif i < fill:
            frames.append(active.scaled(fill - i))
        else:
            frames.append(active.scaled(0.04))
    return frames


def lava(t: float, n: int, p: Params) -> list[Color]:
    stops = [Color(80, 0, 0), Color(220, 30, 0), Color(255, 100, 0), Color(160, 0, 40)]
    return [along(stops, noise(i // 2, t * number(p, "speed") / 3 + i * 0.15)) for i in range(n)]


SPEED = Parameter("speed", "Speed", "number", 3.0, 0.2, 20.0, 0.1)

EFFECTS: dict[str, Effect] = {
    effect.name: effect
    for effect in (
        Effect(
            "rainbow",
            "Rainbow",
            "A rainbow that flows along the strip.",
            "Colorful",
            rainbow,
            (SPEED, Parameter("spread", "Spread", "number", 1.0, 0.1, 4.0, 0.1)),
        ),
        Effect("cycle", "Color cycle", "The whole strip moves through every hue.", "Colorful", cycle, (SPEED,)),
        Effect(
            "gradient",
            "Gradient",
            "A blend of your colors, still or drifting.",
            "Colorful",
            gradient,
            (
                Parameter("colors", "Colors", "colors", ["#ff3c00", "#ff00a0", "#5a00ff"]),
                Parameter("speed", "Speed", "number", 0.0, 0.0, 20.0, 0.1),
            ),
        ),
        Effect(
            "aurora",
            "Aurora",
            "Slow green, teal and violet waves.",
            "Ambient",
            waves,
            (Parameter("colors", "Colors", "colors", ["#00ff80", "#00c8c8", "#6a00ff", "#00ff40"]), SPEED),
        ),
        Effect(
            "ocean",
            "Ocean",
            "Deep blue water moving slowly.",
            "Ambient",
            waves,
            (Parameter("colors", "Colors", "colors", ["#001060", "#0050ff", "#00b4ff", "#003cb4"]), SPEED),
        ),
        Effect(
            "lava",
            "Lava",
            "Warm reds and oranges that drift and merge.",
            "Ambient",
            lava,
            (Parameter("speed", "Speed", "number", 1.0, 0.1, 10.0, 0.1),),
        ),
        Effect(
            "candle",
            "Candle",
            "Warm light that flickers like a flame.",
            "Ambient",
            candle,
            (
                Parameter("color", "Color", "color", "#ff7a1a"),
                Parameter("flicker", "Flicker", "number", 0.45, 0.05, 0.9, 0.05),
            ),
        ),
        Effect("fire", "Fire", "Embers and flames along the strip.", "Ambient", fire, (SPEED,)),
        Effect(
            "breathe",
            "Breathe",
            "One color that fades in and out.",
            "Calm",
            breathe,
            (
                Parameter("color", "Color", "color", "#0050ff"),
                Parameter("period", "Seconds per breath", "number", 5.0, 1.0, 30.0, 0.5),
            ),
        ),
        Effect(
            "twinkle",
            "Twinkle",
            "Sparkles over a quiet background.",
            "Calm",
            twinkle,
            (
                Parameter("color", "Sparkle", "color", "#ffffff"),
                Parameter("background", "Background", "color", "#000a28"),
                Parameter("density", "Density", "number", 0.35, 0.05, 0.9, 0.05),
            ),
        ),
        Effect(
            "scanner",
            "Scanner",
            "A dot that runs back and forth.",
            "Motion",
            scanner,
            (
                Parameter("color", "Color", "color", "#ff0000"),
                Parameter("speed", "Speed", "number", 2.2, 0.2, 10.0, 0.1),
                Parameter("width", "Width", "number", 2.0, 1.0, 6.0, 0.5),
            ),
        ),
        Effect(
            "meteor",
            "Meteor",
            "A bright head with a fading tail.",
            "Motion",
            meteor,
            (
                Parameter("color", "Color", "color", "#a0d2ff"),
                Parameter("speed", "Speed", "number", 8.0, 1.0, 40.0, 0.5),
                Parameter("tail", "Tail", "number", 6.0, 2.0, 15.0, 1.0),
            ),
        ),
        Effect(
            "chase",
            "Chase",
            "Lights that march along the strip.",
            "Motion",
            chase,
            (
                Parameter("colors", "Colors", "colors", ["#ff0000", "#00ff00", "#0000ff"]),
                Parameter("speed", "Speed", "number", 6.0, 0.5, 30.0, 0.5),
                Parameter("gap", "Gap", "number", 2.0, 0.0, 6.0, 1.0),
            ),
        ),
        Effect(
            "heartbeat",
            "Heartbeat",
            "A double pulse like a heartbeat.",
            "Alert",
            heartbeat,
            (
                Parameter("color", "Color", "color", "#ff1478"),
                Parameter("bpm", "Beats per minute", "number", 60.0, 30.0, 180.0, 1.0),
            ),
        ),
        Effect(
            "police",
            "Police",
            "Red and blue flashes on each half.",
            "Alert",
            police,
            (Parameter("rate", "Flashes per second", "number", 6.0, 1.0, 16.0, 0.5),),
        ),
        Effect(
            "strobe",
            "Strobe",
            "Fast on and off flashes.",
            "Alert",
            strobe,
            (
                Parameter("color", "Color", "color", "#ffffff"),
                Parameter("rate", "Flashes per second", "number", 4.0, 0.5, 12.0, 0.5),
            ),
        ),
        Effect(
            "sunrise",
            "Sunrise",
            "Wakes from darkness through red and orange to daylight.",
            "Routine",
            sunrise,
            (Parameter("minutes", "Minutes", "number", 20.0, 1.0, 90.0, 1.0),),
            finite=True,
        ),
        Effect(
            "focus",
            "Focus timer",
            "The strip fills as time passes and blinks when the time is up.",
            "Routine",
            progress,
            (
                Parameter("minutes", "Minutes", "number", 25.0, 1.0, 180.0, 1.0),
                Parameter("color", "Color", "color", "#00c864"),
                Parameter("finished", "Finished color", "color", "#ff3c00"),
            ),
            finite=True,
            tail=8.0,
            finish="restore",
        ),
    )
}
