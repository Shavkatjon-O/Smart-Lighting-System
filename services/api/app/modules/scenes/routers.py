from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import session_of
from app.core.security import require_user
from app.modules.lights.services import get_light
from app.modules.scenes import services
from app.runtime.context import Runtime, runtime_of

router = APIRouter(prefix="/api/scenes", tags=["scenes"], dependencies=[Depends(require_user)])


@router.get("")
async def list_scenes(
    light_id: int = Query(),
    refresh: bool = Query(default=False),
    runtime: Runtime = Depends(runtime_of),
    session: AsyncSession = Depends(session_of),
) -> list[dict]:
    light = await get_light(session, light_id)
    try:
        return await services.catalog(runtime, light.model, refresh)
    except Exception as error:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"scene catalog unavailable: {error}") from error
