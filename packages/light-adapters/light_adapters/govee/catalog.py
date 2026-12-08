from light_adapters.models import Capabilities

RGBIC_STRIP = Capabilities(
    kelvin_min=2000,
    kelvin_max=9000,
    segments=15,
    realtime=True,
    scenes=True,
    music=True,
    gradient=True,
)

PLAIN_RGB = Capabilities(kelvin_min=2000, kelvin_max=9000)

MODELS: dict[str, tuple[str, Capabilities]] = {
    "H619A": ("RGBIC Pro Strip Lights", RGBIC_STRIP),
    "H619B": ("RGBIC Pro Strip Lights", RGBIC_STRIP),
    "H619C": ("RGBIC Pro Strip Lights", RGBIC_STRIP),
    "H619D": ("RGBIC Pro Strip Lights", RGBIC_STRIP),
    "H619E": ("RGBIC Pro Strip Lights", RGBIC_STRIP),
    "H619Z": ("RGBIC Pro Strip Lights", RGBIC_STRIP),
    "H6199": ("DreamView T1 TV Backlight", RGBIC_STRIP),
    "H61A0": ("RGBIC Neon Rope Light", RGBIC_STRIP),
    "H61A1": ("RGBIC Neon Rope Light", RGBIC_STRIP),
    "H61A2": ("RGBIC Neon Rope Light", RGBIC_STRIP),
    "H61A3": ("RGBIC Neon Rope Light", RGBIC_STRIP),
    "H6163": ("RGBIC Strip Lights", RGBIC_STRIP),
}


def describe(model: str) -> tuple[str, Capabilities]:
    return MODELS.get(model.upper(), (f"Light {model}", PLAIN_RGB))
