from fastapi import APIRouter, Depends

from app.core.security import require_user
from app.modules.effects.library import EFFECTS
from light_adapters.govee.packets import MUSIC_EFFECTS

router = APIRouter(prefix="/api/effects", tags=["effects"], dependencies=[Depends(require_user)])


@router.get("")
async def list_effects() -> list[dict[str, object]]:
    return [effect.as_dict() for effect in EFFECTS.values()]


@router.get("/music")
async def list_music_modes() -> list[dict[str, object]]:
    return [{"code": code, "name": name} for code, name in MUSIC_EFFECTS.items()]
