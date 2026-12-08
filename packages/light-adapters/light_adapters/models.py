from dataclasses import dataclass, field
from math import log


@dataclass(frozen=True, slots=True)
class Color:
    r: int
    g: int
    b: int

    def __post_init__(self) -> None:
        for value in (self.r, self.g, self.b):
            if not 0 <= value <= 255:
                raise ValueError("color channels are 0 to 255")

    @classmethod
    def clamped(cls, r: float, g: float, b: float) -> "Color":
        return cls(*(int(max(0, min(255, round(value)))) for value in (r, g, b)))

    @classmethod
    def from_hex(cls, value: str) -> "Color":
        text = value.strip().lstrip("#")
        if len(text) != 6:
            raise ValueError("expected a #rrggbb color")
        return cls(int(text[0:2], 16), int(text[2:4], 16), int(text[4:6], 16))

    def hex(self) -> str:
        return f"#{self.r:02x}{self.g:02x}{self.b:02x}"

    def scaled(self, factor: float) -> "Color":
        return Color.clamped(self.r * factor, self.g * factor, self.b * factor)

    def mix(self, other: "Color", amount: float) -> "Color":
        amount = max(0.0, min(1.0, amount))
        return Color.clamped(
            self.r + (other.r - self.r) * amount,
            self.g + (other.g - self.g) * amount,
            self.b + (other.b - self.b) * amount,
        )


BLACK = Color(0, 0, 0)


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


@dataclass(slots=True)
class LightState:
    on: bool
    brightness: int
    color: Color | None
    kelvin: int | None


@dataclass(frozen=True, slots=True)
class DiscoveredLight:
    device_id: str
    model: str
    address: str
    versions: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class Capabilities:
    power: bool = True
    brightness: bool = True
    color: bool = True
    kelvin_min: int = 2000
    kelvin_max: int = 9000
    segments: int = 0
    realtime: bool = False
    scenes: bool = False
    music: bool = False
    gradient: bool = False

    def as_dict(self) -> dict[str, object]:
        return {
            "power": self.power,
            "brightness": self.brightness,
            "color": self.color,
            "kelvin_min": self.kelvin_min,
            "kelvin_max": self.kelvin_max,
            "segments": self.segments,
            "realtime": self.realtime,
            "scenes": self.scenes,
            "music": self.music,
            "gradient": self.gradient,
        }
