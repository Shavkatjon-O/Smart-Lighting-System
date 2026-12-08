import re
from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.modules.lights.actions import Action

VARIANT = r"^[a-z0-9][a-z0-9_-]{0,31}$"


class AutomationBody(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    enabled: bool = True
    light_ids: list[int] = Field(default_factory=list)
    action: Action
    variants: dict[str, Action] = Field(default_factory=dict)
    restore_after: int | None = Field(default=None, ge=1, le=86400)

    @field_validator("variants")
    @classmethod
    def valid_names(cls, value: dict[str, object]) -> dict[str, object]:
        for name in value:
            if not re.fullmatch(VARIANT, name):
                raise ValueError(f"variant name {name} must be lowercase letters, digits, - or _")
        return value


class AutomationPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    enabled: bool | None = None
    light_ids: list[int] | None = None
    action: Action | None = None
    variants: dict[str, Action] | None = None
    restore_after: int | None = Field(default=None, ge=1, le=86400)


class AutomationView(BaseModel):
    id: int
    name: str
    enabled: bool
    light_ids: list[int]
    action: dict
    variants: dict[str, dict]
    restore_after: int | None
    trigger_count: int
    last_triggered_at: datetime | None
    hook_url: str


class HookBody(BaseModel):
    variant: str | None = None


class HookAccepted(BaseModel):
    accepted: bool
    automation: str
    variant: str | None
