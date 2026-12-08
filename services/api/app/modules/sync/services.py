from app.core.database import Database
from app.modules.sync.models import ScreenSync
from app.modules.sync.schemas import SyncSettings

ROW = 1


async def load(database: Database) -> tuple[bool, SyncSettings]:
    async with database.sessions() as session:
        row = await session.get(ScreenSync, ROW)
        if row is None:
            return False, SyncSettings()
        try:
            settings = SyncSettings.model_validate(row.settings or {})
        except ValueError:
            settings = SyncSettings()
        return bool(row.enabled), settings


async def save(database: Database, enabled: bool, settings: SyncSettings) -> None:
    async with database.sessions() as session:
        row = await session.get(ScreenSync, ROW)
        if row is None:
            row = ScreenSync(id=ROW)
            session.add(row)
        row.enabled = enabled
        row.settings = settings.model_dump()
        await session.commit()
