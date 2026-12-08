from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from pydantic import TypeAdapter
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.lights.actions import Action
from app.modules.lights.services import control
from app.modules.schedules.models import Schedule
from app.modules.schedules.schemas import ScheduleBody, SchedulePatch, ScheduleView
from app.runtime.context import Runtime

ACTION = TypeAdapter(Action)


def next_run(schedule: Schedule, zone: ZoneInfo, now: datetime | None = None) -> datetime | None:
    if not schedule.enabled or not schedule.days:
        return None
    local = (now or datetime.now(UTC)).astimezone(zone)
    hour, minute = (int(part) for part in schedule.time.split(":"))
    for offset in range(8):
        day = local.date() + timedelta(days=offset)
        if day.weekday() not in schedule.days:
            continue
        candidate = datetime(day.year, day.month, day.day, hour, minute, tzinfo=zone)
        if candidate > local:
            return candidate.astimezone(UTC)
    return None


def due_key(schedule: Schedule, zone: ZoneInfo, now: datetime) -> str | None:
    if not schedule.enabled:
        return None
    local = now.astimezone(zone)
    if local.weekday() not in schedule.days:
        return None
    hour, minute = (int(part) for part in schedule.time.split(":"))
    planned = local.replace(hour=hour, minute=minute, second=0, microsecond=0)
    if planned <= local < planned + timedelta(minutes=2):
        key = planned.strftime("%Y-%m-%dT%H:%M")
        if key != schedule.last_fired_key:
            return key
    return None


def view(schedule: Schedule, zone: ZoneInfo) -> ScheduleView:
    return ScheduleView(
        id=schedule.id,
        name=schedule.name,
        enabled=schedule.enabled,
        time=schedule.time,
        days=list(schedule.days or []),
        light_ids=list(schedule.light_ids or []),
        action=schedule.action,
        last_fired_at=schedule.last_fired_at,
        next_run_at=next_run(schedule, zone),
    )


def zone_of(runtime: Runtime) -> ZoneInfo:
    return ZoneInfo(runtime.settings.timezone)


async def get_schedule(session: AsyncSession, schedule_id: int) -> Schedule:
    schedule = await session.get(Schedule, schedule_id)
    if schedule is None:
        raise LookupError(f"schedule {schedule_id} not found")
    return schedule


async def list_schedules(runtime: Runtime, session: AsyncSession) -> list[ScheduleView]:
    schedules = (await session.scalars(select(Schedule).order_by(Schedule.time, Schedule.id))).all()
    return [view(schedule, zone_of(runtime)) for schedule in schedules]


async def create(runtime: Runtime, session: AsyncSession, body: ScheduleBody) -> ScheduleView:
    values = body.model_dump()
    values["action"] = body.action.model_dump()
    schedule = Schedule(**values)
    session.add(schedule)
    await session.commit()
    await session.refresh(schedule)
    return view(schedule, zone_of(runtime))


async def update(runtime: Runtime, session: AsyncSession, schedule_id: int, body: SchedulePatch) -> ScheduleView:
    schedule = await get_schedule(session, schedule_id)
    values = body.model_dump(exclude_unset=True)
    if body.action is not None:
        values["action"] = body.action.model_dump()
    for key, value in values.items():
        setattr(schedule, key, value)
    await session.commit()
    await session.refresh(schedule)
    return view(schedule, zone_of(runtime))


async def delete(session: AsyncSession, schedule_id: int) -> None:
    schedule = await get_schedule(session, schedule_id)
    await session.delete(schedule)
    await session.commit()


async def run(runtime: Runtime, session: AsyncSession, schedule: Schedule, key: str | None = None) -> dict[int, str]:
    results = await control(runtime, session, list(schedule.light_ids or []), ACTION.validate_python(schedule.action))
    schedule.last_fired_at = datetime.now(UTC)
    if key is not None:
        schedule.last_fired_key = key
    await session.commit()
    return results


async def tick(runtime: Runtime, now: datetime | None = None) -> list[int]:
    moment = now or datetime.now(UTC)
    fired = []
    async with runtime.database.sessions() as session:
        schedules = (await session.scalars(select(Schedule).where(Schedule.enabled.is_(True)))).all()
        for schedule in schedules:
            key = due_key(schedule, zone_of(runtime), moment)
            if key is None:
                continue
            await run(runtime, session, schedule, key)
            fired.append(schedule.id)
    return fired
