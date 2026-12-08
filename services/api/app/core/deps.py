from collections.abc import AsyncIterator

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession


async def session_of(request: Request) -> AsyncIterator[AsyncSession]:
    async with request.app.state.runtime.database.sessions() as session:
        yield session
