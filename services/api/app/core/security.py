import hmac
import time

import jwt
from fastapi import HTTPException, Request, WebSocket, status

from app.core.config import Settings

COOKIE = "sls_session"
ALGORITHM = "HS256"


def password_matches(settings: Settings, password: str) -> bool:
    expected = settings.admin_password
    if not expected:
        return False
    return hmac.compare_digest(expected.encode(), password.encode())


def issue(settings: Settings, days: int | None = None) -> str:
    now = int(time.time())
    payload = {"sub": "owner", "iat": now, "exp": now + (days or settings.session_days) * 86400}
    return jwt.encode(payload, signing_key(settings), algorithm=ALGORITHM)


def signing_key(settings: Settings) -> str:
    if not settings.secret_key:
        raise RuntimeError("SLS_SECRET_KEY is not set")
    return settings.secret_key


def token_valid(settings: Settings, token: str | None) -> bool:
    if not token:
        return False
    try:
        jwt.decode(token, signing_key(settings), algorithms=[ALGORITHM])
    except jwt.PyJWTError:
        return False
    return True


def token_from(connection: Request | WebSocket) -> str | None:
    header = connection.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        return header[7:].strip()
    return connection.cookies.get(COOKIE)


def require_user(request: Request) -> None:
    settings = request.app.state.runtime.settings
    if not token_valid(settings, token_from(request)):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "sign in first")
