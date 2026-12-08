from fastapi import APIRouter, Body, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import session_of
from app.core.security import require_user
from app.modules.automations import services
from app.modules.automations.schemas import (
    AutomationBody,
    AutomationPatch,
    AutomationView,
    HookAccepted,
    HookBody,
)
from app.runtime.context import Runtime, runtime_of

router = APIRouter(prefix="/api/automations", tags=["automations"], dependencies=[Depends(require_user)])
hooks = APIRouter(prefix="/api/hooks", tags=["hooks"])


@router.get("", response_model=list[AutomationView])
async def list_automations(
    runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)
) -> list[AutomationView]:
    return await services.list_automations(runtime, session)


@router.post("", response_model=AutomationView, status_code=status.HTTP_201_CREATED)
async def create(
    body: AutomationBody, runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)
) -> AutomationView:
    return await services.create(runtime, session, body)


@router.patch("/{automation_id}", response_model=AutomationView)
async def update(
    automation_id: int,
    body: AutomationPatch,
    runtime: Runtime = Depends(runtime_of),
    session: AsyncSession = Depends(session_of),
) -> AutomationView:
    return await services.update(runtime, session, automation_id, body)


@router.post("/{automation_id}/rotate", response_model=AutomationView)
async def rotate(
    automation_id: int, runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)
) -> AutomationView:
    return await services.rotate(runtime, session, automation_id)


@router.post("/{automation_id}/test", response_model=HookAccepted)
async def test(
    automation_id: int,
    variant: str | None = Query(default=None),
    runtime: Runtime = Depends(runtime_of),
    session: AsyncSession = Depends(session_of),
) -> HookAccepted:
    automation = await services.get_automation(session, automation_id)
    return await services.trigger(runtime, session, automation, variant)


@router.delete("/{automation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete(automation_id: int, session: AsyncSession = Depends(session_of)) -> Response:
    await services.delete(session, automation_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@hooks.post("/{token}", response_model=HookAccepted, status_code=status.HTTP_202_ACCEPTED)
async def hook(
    token: str,
    variant: str | None = Query(default=None),
    body: HookBody | None = Body(default=None),
    runtime: Runtime = Depends(runtime_of),
    session: AsyncSession = Depends(session_of),
) -> HookAccepted:
    automation = await services.by_token(session, token)
    chosen = variant or (body.variant if body else None)
    return await services.trigger(runtime, session, automation, chosen)
