from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import session_of
from app.core.security import require_user
from app.modules.schedules import services
from app.modules.schedules.schemas import ScheduleBody, SchedulePatch, ScheduleView
from app.runtime.context import Runtime, runtime_of

router = APIRouter(prefix="/api/schedules", tags=["schedules"], dependencies=[Depends(require_user)])


@router.get("", response_model=list[ScheduleView])
async def list_schedules(
    runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)
) -> list[ScheduleView]:
    return await services.list_schedules(runtime, session)


@router.post("", response_model=ScheduleView, status_code=status.HTTP_201_CREATED)
async def create(
    body: ScheduleBody, runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)
) -> ScheduleView:
    return await services.create(runtime, session, body)


@router.patch("/{schedule_id}", response_model=ScheduleView)
async def update(
    schedule_id: int,
    body: SchedulePatch,
    runtime: Runtime = Depends(runtime_of),
    session: AsyncSession = Depends(session_of),
) -> ScheduleView:
    return await services.update(runtime, session, schedule_id, body)


@router.delete("/{schedule_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete(schedule_id: int, session: AsyncSession = Depends(session_of)) -> Response:
    await services.delete(session, schedule_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{schedule_id}/run")
async def run_now(
    schedule_id: int, runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)
) -> dict[str, dict[int, str]]:
    schedule = await services.get_schedule(session, schedule_id)
    return {"results": await services.run(runtime, session, schedule)}
