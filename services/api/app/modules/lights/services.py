import asyncio
from datetime import UTC, datetime

from pydantic import TypeAdapter
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.lights.actions import Action, LookAction
from app.modules.lights.models import Light
from app.modules.lights.schemas import LightUpdate, LightView, ScanResult
from app.modules.looks.models import Look
from app.runtime.context import Runtime
from app.runtime.controller import LightRuntime
from light_adapters import DiscoveredLight
from light_adapters.catalog import describe

ACTION = TypeAdapter(Action)


def to_runtime(light: Light) -> LightRuntime:
    _, capabilities = describe(light.model)
    state = dict(light.state or {})
    runtime = LightRuntime(
        id=light.id,
        device_id=light.device_id,
        model=light.model,
        address=light.address,
        segments=light.segments,
        capabilities=capabilities,
    )
    if state:
        runtime.state.update(state)
        if runtime.state.get("mode") in ("effect", "sync"):
            runtime.state["mode"] = "unknown"
            runtime.state["effect"] = None
            runtime.state["sync"] = None
    return runtime


def view(runtime: Runtime, light: Light) -> LightView:
    model_name, capabilities = describe(light.model)
    try:
        live = runtime.controller.view(runtime.controller.get(light.id))
    except LookupError:
        live = {"online": False, "address": light.address, "state": light.state or {}, "running": False}
    caps = capabilities.as_dict()
    caps["segments"] = light.segments
    return LightView(
        id=light.id,
        device_id=light.device_id,
        model=light.model,
        model_name=model_name,
        name=light.name,
        room=light.room,
        address=live["address"],
        segments=light.segments,
        position=light.position,
        hidden=light.hidden,
        online=live["online"],
        running=live["running"],
        capabilities=caps,
        versions=light.versions or {},
        state=live["state"],
        last_seen_at=light.last_seen_at,
    )


async def hydrate(runtime: Runtime) -> None:
    async with runtime.database.sessions() as session:
        lights = (await session.scalars(select(Light))).all()
        for light in lights:
            runtime.controller.put(to_runtime(light))


async def persist_state(runtime: Runtime, live: LightRuntime) -> None:
    async with runtime.database.sessions() as session:
        light = await session.get(Light, live.id)
        if light is None:
            return
        light.state = dict(live.state)
        if live.address and live.address != light.address:
            light.address = live.address
        if live.online:
            light.last_seen_at = datetime.now(UTC)
        await session.commit()


async def list_lights(runtime: Runtime, session: AsyncSession) -> list[LightView]:
    lights = (await session.scalars(select(Light).order_by(Light.position, Light.id))).all()
    return [view(runtime, light) for light in lights]


async def get_light(session: AsyncSession, light_id: int) -> Light:
    light = await session.get(Light, light_id)
    if light is None:
        raise LookupError(f"light {light_id} not found")
    return light


async def upsert(runtime: Runtime, session: AsyncSession, found: DiscoveredLight) -> tuple[Light, bool]:
    light = await session.scalar(select(Light).where(Light.device_id == found.device_id))
    created = light is None
    if light is None:
        model_name, capabilities = describe(found.model)
        count = len((await session.scalars(select(Light.id))).all())
        light = Light(
            device_id=found.device_id,
            model=found.model,
            name=model_name,
            segments=capabilities.segments,
            position=count,
            versions=dict(found.versions),
            state={},
        )
        session.add(light)
    light.address = found.address
    light.model = found.model or light.model
    if found.versions:
        light.versions = dict(found.versions)
    light.last_seen_at = datetime.now(UTC)
    await session.commit()
    await session.refresh(light)
    live = runtime.controller.put(to_runtime(light))
    live.online = True
    return light, created


async def scan(runtime: Runtime, session: AsyncSession, extra: list[str] | None = None) -> ScanResult:
    targets = runtime.settings.target_addresses() + list(extra or [])
    async with runtime.scan_lock:
        found = await runtime.transport.scan(timeout=3.0, targets=targets)
    added = 0
    for item in found:
        _, created = await upsert(runtime, session, item)
        added += int(created)
    for live in list(runtime.controller.lights.values()):
        await runtime.controller.refresh(live)
    return ScanResult(found=len(found), added=added, lights=await list_lights(runtime, session))


async def update(runtime: Runtime, session: AsyncSession, light_id: int, body: LightUpdate) -> LightView:
    light = await get_light(session, light_id)
    values = body.model_dump(exclude_unset=True)
    for key, value in values.items():
        setattr(light, key, value)
    await session.commit()
    await session.refresh(light)
    live = runtime.controller.get(light.id)
    live.segments = light.segments
    result = view(runtime, light)
    await runtime.hub.publish({"type": "light", "id": light.id, **runtime.controller.view(live)})
    return result


async def delete(runtime: Runtime, session: AsyncSession, light_id: int) -> None:
    light = await get_light(session, light_id)
    await runtime.controller.remove(light.id)
    await session.delete(light)
    await session.commit()


async def resolve(session: AsyncSession, action: object) -> object:
    if isinstance(action, LookAction):
        look = await session.get(Look, action.look_id)
        if look is None:
            raise LookupError(f"look {action.look_id} not found")
        return ACTION.validate_python(look.action)
    return action


async def target_ids(session: AsyncSession, light_ids: list[int]) -> list[int]:
    if light_ids:
        return light_ids
    return list((await session.scalars(select(Light.id).where(Light.hidden.is_(False)))).all())


async def control(runtime: Runtime, session: AsyncSession, light_ids: list[int], action: object) -> dict[int, str]:
    resolved = await resolve(session, action)
    ids = await target_ids(session, light_ids)

    async def one(light_id: int) -> tuple[int, str]:
        try:
            await runtime.controller.apply(light_id, resolved)
        except Exception as error:
            return light_id, f"failed: {error}"
        return light_id, "ok"

    results = await asyncio.gather(*(one(light_id) for light_id in ids))
    return dict(results)
