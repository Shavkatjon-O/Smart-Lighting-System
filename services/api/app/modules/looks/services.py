from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.lights.actions import LookAction
from app.modules.lights.services import control
from app.modules.looks.models import Look
from app.modules.looks.schemas import LookBody, LookPatch, LookView
from app.runtime.context import Runtime


def view(look: Look) -> LookView:
    return LookView(id=look.id, name=look.name, action=look.action, position=look.position, created_at=look.created_at)


async def list_looks(session: AsyncSession) -> list[LookView]:
    looks = (await session.scalars(select(Look).order_by(Look.position, Look.id))).all()
    return [view(look) for look in looks]


async def get_look(session: AsyncSession, look_id: int) -> Look:
    look = await session.get(Look, look_id)
    if look is None:
        raise LookupError(f"look {look_id} not found")
    return look


async def create(session: AsyncSession, body: LookBody) -> LookView:
    count = len((await session.scalars(select(Look.id))).all())
    look = Look(name=body.name, action=body.action.model_dump(), position=count)
    session.add(look)
    await session.commit()
    await session.refresh(look)
    return view(look)


async def update(session: AsyncSession, look_id: int, body: LookPatch) -> LookView:
    look = await get_look(session, look_id)
    if body.name is not None:
        look.name = body.name
    if body.position is not None:
        look.position = body.position
    if body.action is not None:
        if isinstance(body.action, LookAction):
            raise ValueError("a look cannot point at another look")
        look.action = body.action.model_dump()
    await session.commit()
    await session.refresh(look)
    return view(look)


async def delete(session: AsyncSession, look_id: int) -> None:
    look = await get_look(session, look_id)
    await session.delete(look)
    await session.commit()


def action_from_state(state: dict) -> dict:
    mode = state.get("mode")
    brightness = state.get("brightness") or None
    if mode == "color" and state.get("color"):
        return {"kind": "color", "color": state["color"], "brightness": brightness}
    if mode == "white" and state.get("kelvin"):
        return {"kind": "white", "kelvin": state["kelvin"], "brightness": brightness}
    if mode == "segments" and state.get("segments"):
        return {"kind": "segments", "colors": state["segments"], "brightness": brightness}
    if mode == "effect" and state.get("effect"):
        effect = state["effect"]
        return {"kind": "effect", "effect": effect["name"], "params": effect["params"], "brightness": brightness}
    if mode == "scene" and state.get("scene"):
        scene = state["scene"]
        return {
            "kind": "scene",
            "code": scene["code"],
            "name": scene.get("name", ""),
            "parameter": scene.get("parameter"),
            "brightness": brightness,
        }
    if mode == "music" and state.get("music"):
        return {"kind": "music", **state["music"]}
    raise ValueError("the light has no color, white, segment, effect, scene or music state to capture")


async def capture(runtime: Runtime, session: AsyncSession, name: str, light_id: int) -> LookView:
    live = runtime.controller.get(light_id)
    body = LookBody.model_validate({"name": name, "action": action_from_state(live.state)})
    return await create(session, body)


async def apply(runtime: Runtime, session: AsyncSession, look_id: int, light_ids: list[int]) -> dict[int, str]:
    await get_look(session, look_id)
    return await control(runtime, session, light_ids, LookAction(look_id=look_id))
