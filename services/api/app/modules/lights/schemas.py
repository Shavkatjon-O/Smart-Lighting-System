from datetime import datetime

from pydantic import BaseModel, Field

from app.modules.lights.actions import Action


class LightView(BaseModel):
    id: int
    device_id: str
    model: str
    model_name: str
    name: str
    room: str | None
    address: str | None
    segments: int
    position: int
    hidden: bool
    online: bool
    running: bool
    capabilities: dict[str, object]
    versions: dict[str, str]
    state: dict[str, object]
    last_seen_at: datetime | None


class LightUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    room: str | None = Field(default=None, max_length=80)
    segments: int | None = Field(default=None, ge=0, le=15)
    position: int | None = None
    hidden: bool | None = None


class AddByAddress(BaseModel):
    address: str = Field(min_length=7, max_length=64)


class ScanResult(BaseModel):
    found: int
    added: int
    lights: list[LightView]


class GroupAction(BaseModel):
    light_ids: list[int] = Field(default_factory=list)
    action: Action
