import asyncio
import copy
import time
from collections.abc import Awaitable, Callable
from contextlib import suppress
from dataclasses import dataclass, field

from app.modules.effects.library import EFFECTS, Effect
from app.modules.lights.actions import (
    BrightnessAction,
    ColorAction,
    EffectAction,
    FlashAction,
    MusicAction,
    PowerAction,
    SceneAction,
    SegmentsAction,
    WhiteAction,
)
from app.runtime.hub import LiveHub
from light_adapters import BLACK, Capabilities, Color
from light_adapters.govee import LanTransport, packets

ControlAction = (
    PowerAction
    | BrightnessAction
    | ColorAction
    | WhiteAction
    | SegmentsAction
    | EffectAction
    | SceneAction
    | MusicAction
    | FlashAction
)


class Unreachable(Exception):
    pass


class Unsupported(Exception):
    pass


def blank_state() -> dict:
    return {
        "on": False,
        "brightness": 100,
        "mode": "unknown",
        "color": None,
        "kelvin": None,
        "segments": None,
        "effect": None,
        "scene": None,
        "music": None,
        "sync": None,
    }


@dataclass
class LightRuntime:
    id: int
    device_id: str
    model: str
    address: str | None
    segments: int
    capabilities: Capabilities
    online: bool = False
    state: dict = field(default_factory=blank_state)
    task: asyncio.Task | None = None
    last_seen: float | None = None
    before: dict | None = None
    paused: bool = False


def mean(colors: list[Color]) -> Color:
    if not colors:
        return BLACK
    count = len(colors)
    return Color.clamped(
        sum(color.r for color in colors) / count,
        sum(color.g for color in colors) / count,
        sum(color.b for color in colors) / count,
    )


def resample(colors: list[str], count: int) -> list[str]:
    if count <= 0 or len(colors) == count:
        return colors
    return [colors[min(len(colors) - 1, int(index * len(colors) / count))] for index in range(count)]


class Controller:
    def __init__(self, transport: LanTransport, hub: LiveHub, fps: float = 20.0) -> None:
        self.transport = transport
        self.hub = hub
        self.fps = fps
        self.lights: dict[int, LightRuntime] = {}
        self.persist: Callable[[LightRuntime], Awaitable[None]] | None = None

    def put(self, runtime: LightRuntime) -> LightRuntime:
        existing = self.lights.get(runtime.id)
        if existing is None:
            self.lights[runtime.id] = runtime
            return runtime
        existing.device_id = runtime.device_id
        existing.model = runtime.model
        existing.address = runtime.address or existing.address
        existing.segments = runtime.segments
        existing.capabilities = runtime.capabilities
        existing.online = existing.online or runtime.online
        return existing

    async def remove(self, light_id: int) -> None:
        runtime = self.lights.pop(light_id, None)
        if runtime is not None:
            await self.stop_effect(runtime)

    def get(self, light_id: int) -> LightRuntime:
        runtime = self.lights.get(light_id)
        if runtime is None:
            raise LookupError(light_id)
        return runtime

    def reachable(self, light_id: int) -> tuple[LightRuntime, str]:
        runtime = self.get(light_id)
        if not runtime.address:
            raise Unreachable(f"light {light_id} has no network address yet")
        return runtime, runtime.address

    def view(self, runtime: LightRuntime) -> dict:
        return {
            "online": runtime.online,
            "address": runtime.address,
            "state": copy.deepcopy(runtime.state),
            "running": runtime.task is not None and not runtime.task.done(),
        }

    async def changed(self, runtime: LightRuntime) -> None:
        if self.persist is not None:
            await self.persist(runtime)
        await self.hub.publish({"type": "light", "id": runtime.id, **self.view(runtime)})

    async def apply(self, light_id: int, action: ControlAction) -> LightRuntime:
        runtime, address = self.reachable(light_id)
        state = runtime.state
        brightness = getattr(action, "brightness", None)
        if state.get("mode") == "sync" and not isinstance(action, (BrightnessAction, FlashAction)):
            await self.transport.realtime(address, False)
            self.set_mode(state, "unknown")
        if isinstance(action, PowerAction):
            if not action.on:
                await self.stop_effect(runtime)
            await self.transport.power(address, action.on)
            state["on"] = action.on
            if action.on and state.get("mode") == "effect" and state.get("effect"):
                await self.start_effect(runtime, state["effect"]["name"], state["effect"]["params"])
        elif isinstance(action, BrightnessAction):
            await self.transport.brightness(address, action.value)
            state["brightness"] = action.value
            state["on"] = True
        elif isinstance(action, FlashAction):
            await self.flash(runtime, action)
            return runtime
        else:
            await self.ensure_on(runtime, address, brightness)
            if isinstance(action, ColorAction):
                await self.stop_effect(runtime)
                await self.transport.color(address, Color.from_hex(action.color))
                self.set_mode(state, "color", color=action.color.lower())
            elif isinstance(action, WhiteAction):
                await self.stop_effect(runtime)
                await self.transport.kelvin(address, action.kelvin)
                self.set_mode(state, "white", kelvin=action.kelvin)
            elif isinstance(action, SegmentsAction):
                await self.stop_effect(runtime)
                await self.paint(runtime, address, action.colors)
            elif isinstance(action, EffectAction):
                await self.start_effect(runtime, action.effect, action.params)
            elif isinstance(action, SceneAction):
                self.require(runtime, "scenes")
                await self.stop_effect(runtime)
                commands = []
                if action.parameter:
                    commands += packets.scene_parameters(action.parameter)
                commands.append(packets.scene(action.code))
                await self.transport.pt_real(address, commands)
                scene = {"code": action.code, "name": action.name, "parameter": action.parameter}
                self.set_mode(state, "scene", scene=scene)
            elif isinstance(action, MusicAction):
                self.require(runtime, "music")
                await self.stop_effect(runtime)
                await self.transport.pt_real(address, [packets.music(action.mode, action.sensitivity)])
                self.set_mode(state, "music", music={"mode": action.mode, "sensitivity": action.sensitivity})
        await self.changed(runtime)
        return runtime

    async def ensure_on(self, runtime: LightRuntime, address: str, brightness: int | None) -> None:
        if not runtime.state.get("on"):
            await self.transport.power(address, True)
            runtime.state["on"] = True
        if brightness is not None:
            await self.transport.brightness(address, brightness)
            runtime.state["brightness"] = brightness

    def require(self, runtime: LightRuntime, capability: str) -> None:
        if not getattr(runtime.capabilities, capability):
            raise Unsupported(f"model {runtime.model} has no {capability}")

    @staticmethod
    def set_mode(state: dict, mode: str, **values: object) -> None:
        state["mode"] = mode
        for key in ("color", "kelvin", "segments", "effect", "scene", "music", "sync"):
            state[key] = values.get(key)

    async def paint(self, runtime: LightRuntime, address: str, colors: list[str]) -> None:
        count = runtime.segments
        if count <= 0:
            average = mean([Color.from_hex(item) for item in colors])
            await self.transport.color(address, average)
            self.set_mode(runtime.state, "color", color=average.hex())
            return
        colors = resample(colors, count)
        groups: dict[str, list[int]] = {}
        for index, value in enumerate(colors):
            groups.setdefault(value, []).append(index)
        commands = [packets.segment_color(Color.from_hex(value), indexes) for value, indexes in groups.items()]
        for start in range(0, len(commands), 8):
            await self.transport.pt_real(address, commands[start : start + 8])
        self.set_mode(runtime.state, "segments", segments=colors)

    async def start_effect(self, runtime: LightRuntime, name: str, params: dict | None) -> None:
        effect = EFFECTS.get(name)
        if effect is None:
            raise LookupError(f"unknown effect {name}")
        resolved = effect.resolve(params)
        previous = copy.deepcopy(runtime.state)
        if previous.get("mode") != "effect" or runtime.before is None:
            runtime.before = previous
        await self.stop_effect(runtime)
        self.set_mode(runtime.state, "effect", effect={"name": name, "params": resolved, "started": time.time()})
        runtime.task = asyncio.create_task(self.run_effect(runtime, effect, resolved, previous))

    async def stop(self, light_id: int) -> LightRuntime:
        runtime, _ = self.reachable(light_id)
        before = runtime.before
        runtime.before = None
        await self.stop_effect(runtime)
        if before and before.get("mode") not in ("effect", "unknown"):
            await self.restore(runtime, before)
        else:
            await self.apply(light_id, WhiteAction(kelvin=2700))
        return runtime

    async def stop_effect(self, runtime: LightRuntime) -> None:
        task = runtime.task
        runtime.task = None
        if task is None or task.done() or task is asyncio.current_task():
            return
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task
        if runtime.capabilities.realtime and runtime.address:
            await self.transport.realtime(runtime.address, False)

    async def run_effect(self, runtime: LightRuntime, effect: Effect, params: dict, previous: dict) -> None:
        count = max(runtime.segments, 1)
        realtime = runtime.capabilities.realtime
        period = 1 / self.fps if realtime else 0.25
        duration = effect.duration(params)
        started = time.monotonic()
        armed = False
        last: list[Color] = []
        while True:
            now = time.monotonic()
            elapsed = now - started
            if duration is not None and elapsed >= duration:
                break
            address = runtime.address
            if address:
                frame = effect.render(elapsed, count, params)
                last = frame
                if realtime:
                    if not armed:
                        await self.transport.realtime(address, True)
                        armed = True
                    await self.transport.frame(address, frame)
                else:
                    await self.transport.color(address, mean(frame), frame=True)
            await asyncio.sleep(max(0.0, period - (time.monotonic() - now)))
        runtime.task = None
        if realtime and runtime.address:
            await self.transport.realtime(runtime.address, False)
        if effect.finish == "restore":
            await self.restore(runtime, previous)
        else:
            await self.apply(runtime.id, ColorAction(color=mean(last).hex()))

    async def join_sync(self, runtime: LightRuntime, source: str, brightness: int | None) -> dict:
        address = runtime.address
        if not address:
            raise Unreachable(f"light {runtime.id} has no network address yet")
        snapshot = copy.deepcopy(runtime.state)
        await self.stop_effect(runtime)
        if not runtime.state.get("on"):
            await self.transport.power(address, True)
            runtime.state["on"] = True
        if brightness is not None:
            await self.transport.brightness(address, brightness)
            runtime.state["brightness"] = brightness
        await self.transport.realtime(address, True)
        self.set_mode(runtime.state, "sync", sync={"source": source})
        await self.changed(runtime)
        return snapshot

    async def leave_sync(self, runtime: LightRuntime, snapshot: dict | None) -> None:
        if runtime.state.get("mode") != "sync":
            return
        if runtime.address:
            await self.transport.realtime(runtime.address, False)
        self.set_mode(runtime.state, "unknown")
        if snapshot and snapshot.get("mode") not in ("sync", "unknown"):
            await self.restore(runtime, snapshot)
            return
        if snapshot and not snapshot.get("on") and runtime.address:
            await self.transport.power(runtime.address, False)
            runtime.state["on"] = False
        if snapshot and snapshot.get("brightness") and runtime.address and runtime.state.get("on"):
            await self.transport.brightness(runtime.address, int(snapshot["brightness"]))
            runtime.state["brightness"] = int(snapshot["brightness"])
        await self.changed(runtime)

    async def flash(self, runtime: LightRuntime, action: FlashAction) -> None:
        address = runtime.address
        if not address:
            raise Unreachable(f"light {runtime.id} has no network address yet")
        snapshot = copy.deepcopy(runtime.state)
        synced = snapshot.get("mode") == "sync"
        await self.stop_effect(runtime)
        color = Color.from_hex(action.color)
        half = action.period / 2
        if not snapshot.get("on"):
            await self.transport.power(address, True)
        if runtime.capabilities.realtime:
            runtime.paused = synced
            try:
                await self.transport.realtime(address, True)
                count = max(runtime.segments, 1)
                for _ in range(action.times):
                    await self.transport.frame(address, [color] * count)
                    await asyncio.sleep(half)
                    await self.transport.frame(address, [BLACK] * count)
                    await asyncio.sleep(half)
                if not synced:
                    await self.transport.realtime(address, False)
            finally:
                runtime.paused = False
            if synced:
                return
        else:
            for _ in range(action.times):
                await self.transport.color(address, color)
                await asyncio.sleep(half)
                await self.transport.brightness(address, 1)
                await asyncio.sleep(half)
                await self.transport.brightness(address, int(snapshot.get("brightness") or 100))
        await self.restore(runtime, snapshot)

    async def restore(self, runtime: LightRuntime, snapshot: dict) -> None:
        mode = snapshot.get("mode")
        brightness = snapshot.get("brightness")
        level = int(brightness) if brightness else None
        if not snapshot.get("on"):
            if runtime.address:
                await self.transport.power(runtime.address, False)
            runtime.state = copy.deepcopy(snapshot)
            await self.changed(runtime)
            return
        runtime.state["on"] = True
        action: ControlAction | None = None
        if mode == "color" and snapshot.get("color"):
            action = ColorAction(color=snapshot["color"], brightness=level)
        elif mode == "white" and snapshot.get("kelvin"):
            action = WhiteAction(kelvin=snapshot["kelvin"], brightness=level)
        elif mode == "segments" and snapshot.get("segments"):
            action = SegmentsAction(colors=snapshot["segments"], brightness=level)
        elif mode == "effect" and snapshot.get("effect"):
            effect = snapshot["effect"]
            if not EFFECTS[effect["name"]].finite:
                action = EffectAction(effect=effect["name"], params=effect["params"], brightness=level)
        elif mode == "scene" and snapshot.get("scene"):
            scene = snapshot["scene"]
            action = SceneAction(
                code=scene["code"], name=scene.get("name", ""), parameter=scene.get("parameter"), brightness=level
            )
        elif mode == "music" and snapshot.get("music"):
            action = MusicAction(**snapshot["music"])
        if action is not None:
            await self.apply(runtime.id, action)
            return
        if level is not None and runtime.address:
            await self.transport.brightness(runtime.address, level)
        await self.changed(runtime)

    async def refresh(self, runtime: LightRuntime) -> bool:
        if not runtime.address:
            return False
        if self.streaming(runtime):
            return runtime.online
        status = await self.transport.status(runtime.address)
        was_online = runtime.online
        before = copy.deepcopy(runtime.state)
        if status is None:
            runtime.online = False
        else:
            runtime.online = True
            runtime.last_seen = time.time()
            state = runtime.state
            running = runtime.task is not None and not runtime.task.done()
            if not running:
                state["on"] = status.on
                state["brightness"] = status.brightness or state.get("brightness")
                if state.get("mode") in ("unknown", "color", "white"):
                    if status.kelvin:
                        self.set_mode(state, "white", kelvin=status.kelvin)
                    elif status.color is not None and status.color != BLACK:
                        self.set_mode(state, "color", color=status.color.hex())
        if was_online != runtime.online or before != runtime.state:
            await self.changed(runtime)
        return runtime.online

    @staticmethod
    def streaming(runtime: LightRuntime) -> bool:
        running = runtime.task is not None and not runtime.task.done()
        return running or runtime.state.get("mode") == "sync"

    async def shutdown(self) -> None:
        for runtime in list(self.lights.values()):
            await self.stop_effect(runtime)
