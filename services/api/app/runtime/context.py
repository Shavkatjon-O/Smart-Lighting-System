import asyncio
from dataclasses import dataclass, field

from fastapi import Request

from app.core.config import Settings
from app.core.database import Database
from app.runtime.controller import Controller
from app.runtime.hub import LiveHub
from app.runtime.sync import ScreenSync
from light_adapters.transports import Transports


@dataclass
class Runtime:
    settings: Settings
    database: Database
    transport: Transports
    hub: LiveHub
    controller: Controller
    sync: ScreenSync
    scan_lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    tasks: set[asyncio.Task] = field(default_factory=set)


def runtime_of(request: Request) -> Runtime:
    return request.app.state.runtime
