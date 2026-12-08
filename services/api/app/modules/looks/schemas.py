from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.modules.lights.actions import Action, LookAction


class LookBody(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    action: Action

    @field_validator("action")
    @classmethod
    def no_nesting(cls, value: object) -> object:
        if isinstance(value, LookAction):
            raise ValueError("a look cannot point at another look")
        return value


class LookPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    action: Action | None = None
    position: int | None = None


class LookView(BaseModel):
    id: int
    name: str
    action: dict
    position: int
    created_at: datetime


class Capture(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    light_id: int


class ApplyLook(BaseModel):
    light_ids: list[int] = Field(default_factory=list)
