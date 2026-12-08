import asyncio
import logging
from contextlib import asynccontextmanager, suppress
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

import app.models as registry
from app.core.config import Settings, get_settings
from app.core.database import Database
from app.modules.auth.routers import router as auth_router
from app.modules.automations.routers import hooks as hooks_router
from app.modules.automations.routers import router as automations_router
from app.modules.effects.routers import router as effects_router
from app.modules.lights import services as lights
from app.modules.lights.routers import router as lights_router
from app.modules.looks.routers import router as looks_router
from app.modules.scenes.routers import router as scenes_router
from app.modules.schedules.routers import router as schedules_router
from app.modules.sync import services as sync_services
from app.modules.sync.routers import router as sync_router
from app.runtime.context import Runtime
from app.runtime.controller import Controller, Unreachable, Unsupported
from app.runtime.hub import LiveHub
from app.runtime.sync import ScreenSync
from app.workers import loops
from light_adapters.govee import LanTransport
from light_adapters.robobloq import UsbTransport
from light_adapters.transports import Transports

log = logging.getLogger("lighting")

TABLES = registry.__all__

ERRORS: list[tuple[type[Exception], int]] = [
    (LookupError, 404),
    (PermissionError, 403),
    (Unreachable, 409),
    (Unsupported, 422),
    (ValueError, 422),
    (OSError, 503),
]


def build_transports(settings: Settings) -> Transports:
    lan = LanTransport(
        bind_address=settings.lan_bind,
        interface_address=settings.lan_interface,
        command_gap=settings.command_gap,
        frame_gap=settings.frame_gap,
    )
    usb = None
    if settings.usb_paths():
        usb = UsbTransport(
            devices=settings.usb_paths(),
            command_gap=settings.usb_command_gap,
            frame_gap=settings.usb_frame_gap,
        )
    return Transports(lan, usb)


def build_runtime(settings: Settings, transport: Transports | None = None) -> Runtime:
    database = Database(settings.database_url)
    transport = transport or build_transports(settings)
    hub = LiveHub()
    controller = Controller(transport, hub)

    async def save(enabled: bool, values: object) -> None:
        await sync_services.save(database, enabled, values)

    sync = ScreenSync(controller, hub, save)
    runtime = Runtime(
        settings=settings, database=database, transport=transport, hub=hub, controller=controller, sync=sync
    )

    async def persist(live: object) -> None:
        await lights.persist_state(runtime, live)

    controller.persist = persist
    return runtime


def create_app(settings: Settings | None = None, transport: Transports | None = None, workers: bool = True) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        runtime = build_runtime(settings, transport)
        application.state.runtime = runtime
        if settings.database_url.startswith("sqlite"):
            path = settings.database_url.split(":///", 1)[-1]
            if path and path != ":memory:":
                Path(path).parent.mkdir(parents=True, exist_ok=True)
        await runtime.transport.start()
        await lights.hydrate(runtime)
        runtime.sync.load(*await sync_services.load(runtime.database))
        tasks = loops.start(runtime) if workers else []
        log.info("lighting service ready with %s lights", len(runtime.controller.lights))
        try:
            yield
        finally:
            for task in tasks + list(runtime.tasks):
                task.cancel()
            for task in tasks + list(runtime.tasks):
                with suppress(asyncio.CancelledError, Exception):
                    await task
            await runtime.sync.shutdown()
            await runtime.controller.shutdown()
            await runtime.transport.close()
            await runtime.database.dispose()

    application = FastAPI(title="Smart Lighting System", version="0.1.0", lifespan=lifespan)

    for kind, code in ERRORS:

        def handler(request: Request, error: Exception, code: int = code) -> JSONResponse:
            return JSONResponse({"detail": str(error)}, status_code=code)

        application.add_exception_handler(kind, handler)

    @application.get("/api/health", tags=["health"])
    async def health() -> dict[str, object]:
        runtime: Runtime = application.state.runtime
        lights_online = sum(1 for live in runtime.controller.lights.values() if live.online)
        return {"status": "ok", "lights": len(runtime.controller.lights), "online": lights_online}

    for router in (
        auth_router,
        lights_router,
        effects_router,
        looks_router,
        schedules_router,
        automations_router,
        hooks_router,
        scenes_router,
        sync_router,
    ):
        application.include_router(router)

    if settings.console_dir and Path(settings.console_dir).is_dir():
        application.mount("/", StaticFiles(directory=settings.console_dir, html=True), name="console")
    return application


app = create_app()
