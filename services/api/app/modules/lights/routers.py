from fastapi import APIRouter, Depends, Response, WebSocket, WebSocketDisconnect, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import session_of
from app.core.security import require_user, token_from, token_valid
from app.modules.lights import services
from app.modules.lights.actions import ActionEnvelope
from app.modules.lights.schemas import AddByAddress, GroupAction, LightUpdate, LightView, ScanResult
from app.runtime.context import Runtime, runtime_of

router = APIRouter(prefix="/api", tags=["lights"])
guarded = [Depends(require_user)]


@router.get("/lights", response_model=list[LightView], dependencies=guarded)
async def list_lights(
    runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)
) -> list[LightView]:
    return await services.list_lights(runtime, session)


@router.post("/lights/scan", response_model=ScanResult, dependencies=guarded)
async def scan(runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)) -> ScanResult:
    return await services.scan(runtime, session)


@router.post("/lights/add", response_model=ScanResult, dependencies=guarded)
async def add_by_address(
    body: AddByAddress, runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)
) -> ScanResult:
    return await services.scan(runtime, session, [body.address])


@router.get("/lights/{light_id}", response_model=LightView, dependencies=guarded)
async def get_light(
    light_id: int, runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)
) -> LightView:
    return services.view(runtime, await services.get_light(session, light_id))


@router.patch("/lights/{light_id}", response_model=LightView, dependencies=guarded)
async def update_light(
    light_id: int,
    body: LightUpdate,
    runtime: Runtime = Depends(runtime_of),
    session: AsyncSession = Depends(session_of),
) -> LightView:
    return await services.update(runtime, session, light_id, body)


@router.delete("/lights/{light_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=guarded)
async def delete_light(
    light_id: int, runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)
) -> Response:
    await services.delete(runtime, session, light_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/lights/{light_id}/action", response_model=LightView, dependencies=guarded)
async def act(
    light_id: int,
    body: ActionEnvelope,
    runtime: Runtime = Depends(runtime_of),
    session: AsyncSession = Depends(session_of),
) -> LightView:
    light = await services.get_light(session, light_id)
    resolved = await services.resolve(session, body.action)
    await runtime.controller.apply(light.id, resolved)
    return services.view(runtime, light)


@router.post("/lights/{light_id}/stop", response_model=LightView, dependencies=guarded)
async def stop(
    light_id: int, runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)
) -> LightView:
    light = await services.get_light(session, light_id)
    await runtime.controller.stop(light.id)
    return services.view(runtime, light)


@router.post("/lights/{light_id}/refresh", response_model=LightView, dependencies=guarded)
async def refresh(
    light_id: int, runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)
) -> LightView:
    light = await services.get_light(session, light_id)
    await runtime.controller.refresh(runtime.controller.get(light.id))
    return services.view(runtime, light)


@router.post("/actions", dependencies=guarded)
async def act_on_group(
    body: GroupAction, runtime: Runtime = Depends(runtime_of), session: AsyncSession = Depends(session_of)
) -> dict[str, dict[int, str]]:
    return {"results": await services.control(runtime, session, body.light_ids, body.action)}


@router.websocket("/live")
async def live(socket: WebSocket) -> None:
    runtime: Runtime = socket.app.state.runtime
    if not token_valid(runtime.settings, token_from(socket)):
        await socket.close(code=4401)
        return
    await runtime.hub.join(socket)
    try:
        while True:
            await socket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        runtime.hub.leave(socket)
