from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.modules.lights.actions import Action

TIME = r"^([01][0-9]|2[0-3]):[0-5][0-9]$"


def check_days(value: list[int]) -> list[int]:
    if any(day < 0 or day > 6 for day in value):
        raise ValueError("days are 0 for Monday to 6 for Sunday")
    return sorted(set(value))


class ScheduleBody(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    enabled: bool = True
    time: str = Field(pattern=TIME)
    days: list[int] = Field(default_factory=lambda: [0, 1, 2, 3, 4, 5, 6])
    light_ids: list[int] = Field(default_factory=list)
    action: Action

    @field_validator("days")
    @classmethod
    def valid_days(cls, value: list[int]) -> list[int]:
        return check_days(value)


class SchedulePatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    enabled: bool | None = None
    time: str | None = Field(default=None, pattern=TIME)
    days: list[int] | None = None
    light_ids: list[int] | None = None
    action: Action | None = None

    @field_validator("days")
    @classmethod
    def valid_days(cls, value: list[int] | None) -> list[int] | None:
        return None if value is None else check_days(value)


class ScheduleView(BaseModel):
    id: int
    name: str
    enabled: bool
    time: str
    days: list[int]
    light_ids: list[int]
    action: dict
    last_fired_at: datetime | None
    next_run_at: datetime | None
