import json
import time
from pathlib import Path

import httpx

from app.runtime.context import Runtime

HEADERS = {
    "AppVersion": "9999999",
    "User-Agent": "GoveeHome/5.6.01 (com.ihoment.GoVeeSensor; build:2; iOS 16.5.0) Alamofire/5.6.4",
}
MAX_AGE = 7 * 86400

memory: dict[str, tuple[float, list[dict]]] = {}


def cache_dir(runtime: Runtime) -> Path:
    url = runtime.settings.database_url
    if url.startswith("sqlite") and ":///" in url:
        path = url.split(":///", 1)[1]
        if path and path != ":memory:":
            return Path(path).parent / "scenes"
    return Path("data") / "scenes"


def flatten(payload: dict) -> list[dict]:
    scenes = []
    for category in (payload.get("data") or {}).get("categories") or []:
        for scene in category.get("scenes") or []:
            for index, effect in enumerate(scene.get("lightEffects") or []):
                code = effect.get("sceneCode")
                if code is None:
                    continue
                name = scene.get("sceneName") or effect.get("scenceName") or f"Scene {code}"
                variant = effect.get("scenceName") or ""
                scenes.append(
                    {
                        "id": f"{scene.get('sceneId')}-{index}",
                        "name": name if not variant or variant == name else f"{name} {variant}",
                        "category": category.get("categoryName") or "Other",
                        "code": int(code),
                        "parameter": effect.get("scenceParam") or None,
                        "kind": int(effect.get("sceneType") or 0),
                        "version": int(effect.get("cmdVersion") or 0),
                        "icon": (scene.get("iconUrls") or [None])[0] if scene.get("iconUrls") else None,
                    }
                )
    return scenes


async def catalog(runtime: Runtime, model: str, refresh: bool = False) -> list[dict]:
    key = model.upper()
    now = time.time()
    cached = memory.get(key)
    if cached and not refresh and now - cached[0] < MAX_AGE:
        return cached[1]
    path = cache_dir(runtime) / f"{key}.json"
    if path.exists() and not refresh and now - path.stat().st_mtime < MAX_AGE:
        scenes = flatten(json.loads(path.read_text()))
        memory[key] = (path.stat().st_mtime, scenes)
        return scenes
    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.get(runtime.settings.scene_library_url, params={"sku": key}, headers=HEADERS)
        response.raise_for_status()
        payload = response.json()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload))
    scenes = flatten(payload)
    memory[key] = (now, scenes)
    return scenes
