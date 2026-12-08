from typing import Literal

from pydantic import BaseModel, Field, model_validator


class FrameSides(BaseModel):
    left: int = Field(default=0, ge=0, le=80)
    top: int = Field(default=0, ge=0, le=80)
    right: int = Field(default=0, ge=0, le=80)
    bottom: int = Field(default=0, ge=0, le=80)

    def total(self) -> int:
        return self.left + self.top + self.right + self.bottom


class LightSync(BaseModel):
    light_id: int
    layout: Literal["columns", "frame", "average"] = "columns"
    edge: Literal["full", "top", "bottom"] = "full"
    depth: float = Field(default=0.25, ge=0.05, le=1.0)
    reverse: bool = False
    frame: FrameSides | None = None


class SyncSettings(BaseModel):
    lights: list[LightSync] = Field(default_factory=list, max_length=32)
    smoothing: int = Field(default=150, ge=0, le=2000)
    saturation: float = Field(default=1.2, ge=0.5, le=2.0)
    brightness: int | None = Field(default=100, ge=1, le=100)
    black_bars: bool = True
    fps: int = Field(default=25, ge=10, le=40)

    @model_validator(mode="after")
    def unique_lights(self) -> "SyncSettings":
        ids = [item.light_id for item in self.lights]
        if len(ids) != len(set(ids)):
            raise ValueError("each light can appear once")
        return self

    def setup(self, light_id: int) -> LightSync:
        for item in self.lights:
            if item.light_id == light_id:
                return item
        return LightSync(light_id=light_id)


class ScreenSize(BaseModel):
    width: int
    height: int


class SourceView(BaseModel):
    id: str
    name: str
    kind: Literal["agent", "browser"]
    width: int
    height: int
    fps: float
    since: float
    screen: ScreenSize | None = None


class SyncView(BaseModel):
    enabled: bool
    running: bool
    settings: SyncSettings
    source: SourceView | None
    sources: list[SourceView]
    lights: list[int]
