import asyncio
import logging

from app.modules.lights import services as lights
from app.modules.schedules import services as schedules
from app.runtime.context import Runtime

log = logging.getLogger("lighting.workers")


async def every(seconds: float, job, name: str) -> None:
    while True:
        try:
            await job()
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("%s failed", name)
        await asyncio.sleep(seconds)


async def discover(runtime: Runtime) -> None:
    async with runtime.database.sessions() as session:
        result = await lights.scan(runtime, session)
    if result.added:
        log.info("discovered %s new lights", result.added)


async def poll(runtime: Runtime) -> None:
    for live in list(runtime.controller.lights.values()):
        await runtime.controller.refresh(live)


async def schedule(runtime: Runtime) -> None:
    fired = await schedules.tick(runtime)
    if fired:
        log.info("ran schedules %s", fired)


def start(runtime: Runtime) -> list[asyncio.Task]:
    settings = runtime.settings
    jobs = [
        every(settings.discovery_interval, lambda: discover(runtime), "discovery"),
        every(settings.poll_interval, lambda: poll(runtime), "status poll"),
        every(15.0, lambda: schedule(runtime), "scheduler"),
    ]
    return [asyncio.create_task(job) for job in jobs]
