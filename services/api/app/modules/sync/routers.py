from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect

from app.core.security import require_user, token_from, token_valid
from app.modules.sync.schemas import SyncSettings, SyncView
from app.runtime.context import Runtime, runtime_of

router = APIRouter(prefix="/api/sync", tags=["sync"])
guarded = [Depends(require_user)]


@router.get("", response_model=SyncView, dependencies=guarded)
async def read(runtime: Runtime = Depends(runtime_of)) -> SyncView:
    return runtime.sync.view()


@router.put("/settings", response_model=SyncView, dependencies=guarded)
async def configure(body: SyncSettings, runtime: Runtime = Depends(runtime_of)) -> SyncView:
    return await runtime.sync.configure(body)


@router.post("/start", response_model=SyncView, dependencies=guarded)
async def start(runtime: Runtime = Depends(runtime_of)) -> SyncView:
    return await runtime.sync.start()


@router.post("/stop", response_model=SyncView, dependencies=guarded)
async def stop(runtime: Runtime = Depends(runtime_of)) -> SyncView:
    return await runtime.sync.stop()


@router.websocket("/source")
async def source(socket: WebSocket, name: str = "Screen", kind: str = "agent") -> None:
    runtime: Runtime = socket.app.state.runtime
    await socket.accept()
    if not token_valid(runtime.settings, token_from(socket)):
        await socket.close(code=4401)
        return
    feed = await runtime.sync.connect(socket, name, kind)
    try:
        while True:
            message = await socket.receive()
            if message["type"] == "websocket.disconnect":
                break
            payload = message.get("bytes")
            if payload is not None:
                if not runtime.sync.receive(feed, payload):
                    await socket.close(code=4400)
                    break
            elif message.get("text") is not None:
                runtime.sync.hello(feed, message["text"])
    except WebSocketDisconnect:
        pass
    finally:
        await runtime.sync.disconnect(feed)
