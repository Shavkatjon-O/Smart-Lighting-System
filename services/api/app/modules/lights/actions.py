import re
from typing import Annotated, Literal

from pydantic import BaseModel, Field, field_validator

HEX = r"^#[0-9a-fA-F]{6}$"


class PowerAction(BaseModel):
    kind: Literal["power"] = "power"
    on: bool


class BrightnessAction(BaseModel):
    kind: Literal["brightness"] = "brightness"
    value: int = Field(ge=1, le=100)


class ColorAction(BaseModel):
    kind: Literal["color"] = "color"
    color: str = Field(pattern=HEX)
    brightness: int | None = Field(default=None, ge=1, le=100)


class WhiteAction(BaseModel):
    kind: Literal["white"] = "white"
    kelvin: int = Field(ge=1000, le=10000)
    brightness: int | None = Field(default=None, ge=1, le=100)


class SegmentsAction(BaseModel):
    kind: Literal["segments"] = "segments"
    colors: list[str] = Field(min_length=1, max_length=64)
    brightness: int | None = Field(default=None, ge=1, le=100)

    @field_validator("colors")
    @classmethod
    def check_colors(cls, value: list[str]) -> list[str]:
        for item in value:
            if not re.fullmatch(HEX, item):
                raise ValueError(f"{item} is not a #rrggbb color")
        return [item.lower() for item in value]


class EffectAction(BaseModel):
    kind: Literal["effect"] = "effect"
    effect: str
    params: dict[str, object] = Field(default_factory=dict)
    brightness: int | None = Field(default=None, ge=1, le=100)


class SceneAction(BaseModel):
    kind: Literal["scene"] = "scene"
    code: int = Field(ge=0, le=65535)
    name: str = ""
    parameter: str | None = None
    brightness: int | None = Field(default=None, ge=1, le=100)


class MusicAction(BaseModel):
    kind: Literal["music"] = "music"
    mode: int = Field(default=5, ge=0, le=255)
    sensitivity: int = Field(default=80, ge=0, le=100)


class FlashAction(BaseModel):
    kind: Literal["flash"] = "flash"
    color: str = Field(pattern=HEX)
    times: int = Field(default=3, ge=1, le=20)
    period: float = Field(default=0.6, ge=0.2, le=5.0)


class LookAction(BaseModel):
    kind: Literal["look"] = "look"
    look_id: int


Action = Annotated[
    PowerAction
    | BrightnessAction
    | ColorAction
    | WhiteAction
    | SegmentsAction
    | EffectAction
    | SceneAction
    | MusicAction
    | FlashAction
    | LookAction,
    Field(discriminator="kind"),
]


class ActionEnvelope(BaseModel):
    action: Action
