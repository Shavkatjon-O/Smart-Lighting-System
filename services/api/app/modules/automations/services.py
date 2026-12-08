import asyncio
import copy
import secrets
from datetime import UTC, datetime

from pydantic import TypeAdapter
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.automations.models import Automation
from app.modules.automations.schemas import AutomationBody, AutomationPatch, AutomationView, HookAccepted
from app.modules.lights.actions import Action, FlashAction
from app.modules.lights.services import control, resolve, target_ids
from app.runtime.context import Runtime

ACTION = TypeAdapter(Action)


def hook_url(runtime: Runtime, automation: Automation) -> str:
    return f"{runtime.settings.public_url.rstrip('/')}/api/hooks/{automation.token}"


def view(runtime: Runtime, automation: Automation) -> AutomationView:
    return AutomationView(
        id=automation.id,
        name=automation.name,
        enabled=automation.enabled,
        light_ids=list(automation.light_ids or []),
        action=automation.action,
        variants=dict(automation.variants or {}),
        restore_after=automation.restore_after,
        trigger_count=automation.trigger_count,
        last_triggered_at=automation.last_triggered_at,
        hook_url=hook_url(runtime, automation),
    )


def dump(body: AutomationBody | AutomationPatch) -> dict:
    values = body.model_dump(exclude_unset=True)
    if body.action is not None:
        values["action"] = body.action.model_dump()
    if body.variants is not None:
        values["variants"] = {name: action.model_dump() for name, action in body.variants.items()}
    return values


async def get_automation(session: AsyncSession, automation_id: int) -> Automation:
    automation = await session.get(Automation, automation_id)
    if automation is None:
        raise LookupError(f"automation {automation_id} not found")
    return automation


async def list_automations(runtime: Runtime, session: AsyncSession) -> list[AutomationView]:
    automations = (await session.scalars(select(Automation).order_by(Automation.id))).all()
    return [view(runtime, automation) for automation in automations]


async def create(runtime: Runtime, session: AsyncSession, body: AutomationBody) -> AutomationView:
    values = dump(body)
    values.setdefault("variants", {})
    automation = Automation(token=secrets.token_urlsafe(24), **values)
    session.add(automation)
    await session.commit()
    await session.refresh(automation)
    return view(runtime, automation)


async def update(runtime: Runtime, session: AsyncSession, automation_id: int, body: AutomationPatch) -> AutomationView:
    automation = await get_automation(session, automation_id)
    for key, value in dump(body).items():
        setattr(automation, key, value)
    await session.commit()
    await session.refresh(automation)
    return view(runtime, automation)


async def rotate(runtime: Runtime, session: AsyncSession, automation_id: int) -> AutomationView:
    automation = await get_automation(session, automation_id)
    automation.token = secrets.token_urlsafe(24)
    await session.commit()
    await session.refresh(automation)
    return view(runtime, automation)


async def delete(session: AsyncSession, automation_id: int) -> None:
    automation = await get_automation(session, automation_id)
    await session.delete(automation)
    await session.commit()


async def perform(runtime: Runtime, light_ids: list[int], action_data: dict, restore_after: int | None) -> None:
    async with runtime.database.sessions() as session:
        action = await resolve(session, ACTION.validate_python(action_data))
        ids = await target_ids(session, light_ids)
        snapshots = {}
        for light_id in ids:
            try:
                snapshots[light_id] = copy.deepcopy(runtime.controller.get(light_id).state)
            except LookupError:
                continue
        await control(runtime, session, ids, action)
    if restore_after and not isinstance(action, FlashAction):
        await asyncio.sleep(restore_after)
        for light_id, snapshot in snapshots.items():
            try:
                await runtime.controller.restore(runtime.controller.get(light_id), snapshot)
            except Exception:
                continue


async def trigger(runtime: Runtime, session: AsyncSession, automation: Automation, variant: str | None) -> HookAccepted:
    if not automation.enabled:
        raise PermissionError("automation is turned off")
    action = automation.action
    if variant:
        variants = automation.variants or {}
        if variant not in variants:
            raise LookupError(f"automation has no variant {variant}")
        action = variants[variant]
    automation.trigger_count += 1
    automation.last_triggered_at = datetime.now(UTC)
    await session.commit()
    task = asyncio.create_task(perform(runtime, list(automation.light_ids or []), action, automation.restore_after))
    runtime.tasks.add(task)
    task.add_done_callback(runtime.tasks.discard)
    return HookAccepted(accepted=True, automation=automation.name, variant=variant)


async def by_token(session: AsyncSession, token: str) -> Automation:
    automation = await session.scalar(select(Automation).where(Automation.token == token))
    if automation is None:
        raise LookupError("unknown hook")
    return automation
