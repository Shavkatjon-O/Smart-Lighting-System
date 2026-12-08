from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import session_of
from app.core.security import require_user
from app.modules.looks import services
from app.modules.looks.schemas import ApplyLook, Capture, LookBody, LookPatch, LookView
from app.runtime.context import Runtime, runtime_of

router = APIRouter(prefix="/api/looks", tags=["looks"], dependencies=[Depends(require_user)])


@router.get("", response_model=list[LookView])
async def list_looks(session: AsyncSession = Depends(session_of)) -> list[LookView]:
    return await services.list_looks(session)


@router.post("", response_model=LookView, status_code=status.HTTP_201_CREATED)
async def create(body: LookBody, session: AsyncSession = Depends(session_of)) -> LookView:
    return await services.create(session, body)


@router.post("/capture", response_model=LookView, status_code=status.HTTP_201_CREATED)
async def capture(
    body: Capture, runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)
) -> LookView:
    return await services.capture(runtime, session, body.name, body.light_id)


@router.patch("/{look_id}", response_model=LookView)
async def update(look_id: int, body: LookPatch, session: AsyncSession = Depends(session_of)) -> LookView:
    return await services.update(session, look_id, body)


@router.delete("/{look_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete(look_id: int, session: AsyncSession = Depends(session_of)) -> Response:
    await services.delete(session, look_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{look_id}/apply")
async def apply(
    look_id: int,
    body: ApplyLook,
    runtime: Runtime = Depends(runtime_of),
    session: AsyncSession = Depends(session_of),
) -> dict[str, dict[int, str]]:
    return {"results": await services.apply(runtime, session, look_id, body.light_ids)}
