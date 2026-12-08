import asyncio
import json
import logging
import math
import secrets
import time
from collections import deque
from collections.abc import Awaitable, Callable
from contextlib import suppress
from dataclasses import dataclass, field

from fastapi import WebSocket

from app.modules.sync import imaging
from app.modules.sync.schemas import LightSync, ScreenSize, SourceView, SyncSettings, SyncView
from app.runtime.controller import Controller, LightRuntime, Unreachable
from app.runtime.hub import LiveHub
from light_adapters import Color

log = logging.getLogger("lighting.sync")

IDLE = 3.0
REARM = 10.0
PREVIEW = 0.1
CAPTURE_WIDTH = 64
CUT = 0.12
CUT_HOLD = 0.1
CUT_SMOOTHING = 0.035


@dataclass
class Source:
    id: str
    name: str
    kind: str
    socket: WebSocket
    since: float
    order: int
    screen: ScreenSize | None = None
    image: imaging.Image | None = None
    received: float = 0.0
    stamps: deque = field(default_factory=lambda: deque(maxlen=120))
    capturing: tuple | None = None

    def rate(self, now: float) -> float:
        recent = [stamp for stamp in self.stamps if now - stamp <= 2.0]
        if len(recent) < 2:
            return 0.0
        span = recent[-1] - recent[0]
        return round((len(recent) - 1) / span, 1) if span > 0 else 0.0

    def view(self, now: float) -> SourceView:
        return SourceView(
            id=self.id,
            name=self.name,
            kind="browser" if self.kind == "browser" else "agent",
            width=self.image.width if self.image else 0,
            height=self.image.height if self.image else 0,
            fps=self.rate(now),
            since=self.since,
            screen=self.screen,
        )


@dataclass
class Drive:
    runtime: LightRuntime
    snapshot: dict
    current: list[imaging.Rgb]
    target: list[imaging.Rgb]
    armed: float = 0.0
    sent: list[tuple[int, int, int]] | None = None


class ScreenSync:
    def __init__(
        self,
        controller: Controller,
        hub: LiveHub,
        save: Callable[[bool, SyncSettings], Awaitable[None]] | None = None,
    ) -> None:
        self.controller = controller
        self.hub = hub
        self.save = save
        self.enabled = False
        self.settings = SyncSettings()
        self.sources: dict[str, Source] = {}
        self.drives: dict[int, Drive] = {}
        self.left: set[int] = set()
        self.bars = imaging.BarTracker()
        self.task: asyncio.Task | None = None
        self.seen: imaging.Image | None = None
        self.last_mean: imaging.Rgb | None = None
        self.fast_until = 0.0
        self.last_tick = 0.0
        self.last_preview = 0.0
        self.counter = 0
        self.lock = asyncio.Lock()

    def load(self, enabled: bool, settings: SyncSettings) -> None:
        self.enabled = enabled
        self.settings = settings
        if enabled:
            self.ensure_task()

    def active(self) -> Source | None:
        if not self.sources:
            return None
        return max(self.sources.values(), key=lambda source: source.order)

    def running(self) -> bool:
        return self.enabled and bool(self.drives)

    def view(self) -> SyncView:
        now = time.monotonic()
        active = self.active()
        ordered = sorted(self.sources.values(), key=lambda source: source.order, reverse=True)
        return SyncView(
            enabled=self.enabled,
            running=self.running(),
            settings=self.settings,
            source=active.view(now) if active else None,
            sources=[source.view(now) for source in ordered],
            lights=sorted(self.drives),
        )

    async def publish(self) -> None:
        await self.hub.publish({"type": "sync", **self.view().model_dump(mode="json")})

    async def persist(self) -> None:
        if self.save is not None:
            await self.save(self.enabled, self.settings)

    async def start(self) -> SyncView:
        async with self.lock:
            self.enabled = True
            self.left.clear()
            await self.persist()
            self.ensure_task()
        await self.announce()
        await self.publish()
        return self.view()

    async def stop(self) -> SyncView:
        async with self.lock:
            self.enabled = False
            await self.persist()
            await self.halt()
        await self.announce()
        await self.publish()
        return self.view()

    async def configure(self, settings: SyncSettings) -> SyncView:
        for item in settings.lights:
            runtime = self.controller.lights.get(item.light_id)
            if runtime is None:
                raise LookupError(f"light {item.light_id} not found")
            if item.layout == "frame" and item.frame is not None and item.frame.total() != max(runtime.segments, 1):
                raise ValueError(f"the frame sides of light {item.light_id} must add up to {runtime.segments}")
        async with self.lock:
            self.settings = settings
            await self.persist()
            wanted = set(self.targets())
            for light_id in list(self.drives):
                if light_id not in wanted:
                    drive = self.drives.pop(light_id)
                    await self.release(drive)
            self.seen = None
        await self.announce()
        await self.publish()
        return self.view()

    def targets(self) -> list[int]:
        if self.settings.lights:
            return [item.light_id for item in self.settings.lights]
        return [light_id for light_id, runtime in self.controller.lights.items() if runtime.capabilities.realtime]

    async def connect(self, socket: WebSocket, name: str, kind: str) -> Source:
        self.counter += 1
        source = Source(
            id=secrets.token_hex(3),
            name=(name or "Screen").strip()[:60] or "Screen",
            kind="browser" if kind == "browser" else "agent",
            socket=socket,
            since=time.time(),
            order=self.counter,
        )
        self.sources[source.id] = source
        log.info("screen source %s connected (%s)", source.name, source.kind)
        await self.announce()
        await self.publish()
        return source

    async def disconnect(self, source: Source) -> None:
        if self.sources.pop(source.id, None) is None:
            return
        log.info("screen source %s disconnected", source.name)
        await self.announce()
        await self.publish()

    def hello(self, source: Source, text: str) -> None:
        with suppress(ValueError, TypeError, AttributeError):
            message = json.loads(text)
            if message.get("type") == "hello" and isinstance(message.get("screen"), dict):
                source.screen = ScreenSize.model_validate(message["screen"])

    def receive(self, source: Source, payload: bytes) -> bool:
        try:
            image = imaging.Image.parse(payload)
        except ValueError:
            return False
        now = time.monotonic()
        source.image = image
        source.received = now
        source.stamps.append(now)
        return True

    async def announce(self) -> None:
        active = self.active()
        for source in list(self.sources.values()):
            on = self.enabled and source is active
            message = {"type": "capture", "on": on}
            if on:
                message.update(width=CAPTURE_WIDTH, fps=self.settings.fps)
            signature = tuple(sorted(message.items()))
            if signature == source.capturing:
                continue
            source.capturing = signature
            if not on:
                source.image = None
            with suppress(Exception):
                await source.socket.send_text(json.dumps(message))

    def ensure_task(self) -> None:
        if self.task is None or self.task.done():
            self.task = asyncio.create_task(self.run())

    async def halt(self) -> None:
        task = self.task
        self.task = None
        if task is not None and not task.done() and task is not asyncio.current_task():
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
        await self.release_all()

    async def shutdown(self) -> None:
        await self.halt()
        for source in list(self.sources.values()):
            with suppress(Exception):
                await source.socket.close()
        self.sources.clear()

    async def run(self) -> None:
        self.last_tick = time.monotonic()
        while self.enabled:
            tick = time.monotonic()
            try:
                await self.step(tick)
            except Exception:
                log.exception("screen sync step failed")
                await asyncio.sleep(1.0)
            period = 1 / self.settings.fps
            await asyncio.sleep(max(0.005, period - (time.monotonic() - tick)))

    async def step(self, now: float) -> None:
        source = self.active()
        fresh = source is not None and source.image is not None and now - source.received < IDLE
        if not fresh:
            self.last_tick = now
            if self.drives:
                async with self.lock:
                    await self.release_all()
                await self.publish()
            return
        joined = await self.take_over(source)
        image = source.image
        if image is not self.seen or joined:
            self.seen = image
            self.compute(image, now)
        elapsed = max(0.0, now - self.last_tick)
        self.last_tick = now
        smoothing = self.settings.smoothing / 1000
        if now < self.fast_until:
            smoothing = min(smoothing, CUT_SMOOTHING)
        blend = 1.0 if smoothing <= 0 else 1.0 - math.exp(-elapsed / smoothing)
        sends = []
        frames: dict[str, list[str]] = {}
        for light_id, drive in list(self.drives.items()):
            runtime = drive.runtime
            if runtime.state.get("mode") != "sync":
                self.drives.pop(light_id, None)
                self.left.add(light_id)
                continue
            if runtime.paused or not runtime.address:
                continue
            drive.current = [
                tuple(old + (new - old) * blend for old, new in zip(current, target))
                for current, target in zip(drive.current, drive.target)
            ]
            sent = drive.sent or [None] * len(drive.current)
            levels = [imaging.steady(rgb, last) for rgb, last in zip(drive.current, sent)]
            drive.sent = levels
            colors = [Color(*values) for values in levels]
            frames[str(light_id)] = [color.hex() for color in colors]
            sends.append(self.push(drive, runtime.address, colors, now))
        if sends:
            await asyncio.gather(*sends, return_exceptions=True)
        if frames and now - self.last_preview >= PREVIEW:
            self.last_preview = now
            await self.hub.publish({"type": "sync_frame", "colors": frames})

    async def push(self, drive: Drive, address: str, colors: list[Color], now: float) -> None:
        if now - drive.armed > REARM:
            drive.armed = now
            await self.controller.transport.realtime(address, True)
        await self.controller.transport.frame(address, colors)

    async def take_over(self, source: Source) -> bool:
        joined = False
        for light_id in self.targets():
            if light_id in self.drives or light_id in self.left:
                continue
            runtime = self.controller.lights.get(light_id)
            if runtime is None or not runtime.address or not runtime.capabilities.realtime:
                continue
            try:
                async with self.lock:
                    if not self.enabled:
                        return joined
                    snapshot = await self.controller.join_sync(runtime, source.name, self.settings.brightness)
            except Unreachable:
                continue
            count = max(runtime.segments, 1)
            black = (0.0, 0.0, 0.0)
            self.drives[light_id] = Drive(
                runtime=runtime,
                snapshot=snapshot,
                current=[black] * count,
                target=[black] * count,
                armed=time.monotonic(),
            )
            joined = True
        if joined:
            await self.publish()
        return joined

    def compute(self, image: imaging.Image, now: float) -> None:
        box = self.bars.update(image, now) if self.settings.black_bars else image.full()
        linear = imaging.linearize(image)
        overall = imaging.average(linear, image.width, box)
        cut = self.last_mean is not None and imaging.distance(overall, self.last_mean) > CUT
        self.last_mean = overall
        for light_id, drive in self.drives.items():
            setup: LightSync = self.settings.setup(light_id)
            count = len(drive.current)
            regions = imaging.regions(setup, count, box)
            raw = [imaging.average(linear, image.width, region) for region in regions]
            if setup.layout != "average":
                raw = imaging.blur(raw)
            target = [imaging.adjust(rgb, self.settings.saturation) for rgb in raw]
            if imaging.moved(drive.target, target) >= 0.5:
                cut = True
            drive.target = target
        if cut:
            self.fast_until = now + CUT_HOLD

    async def release(self, drive: Drive) -> None:
        with suppress(Exception):
            await self.controller.leave_sync(drive.runtime, drive.snapshot)

    async def release_all(self) -> None:
        drives = list(self.drives.values())
        self.drives.clear()
        self.seen = None
        self.last_mean = None
        for drive in drives:
            await self.release(drive)
