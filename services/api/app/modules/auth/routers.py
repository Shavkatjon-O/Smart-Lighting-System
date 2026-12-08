from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field

from app.core.security import COOKIE, issue, password_matches, require_user, token_from, token_valid
from app.runtime.context import Runtime, runtime_of

router = APIRouter(prefix="/api/auth", tags=["auth"])


class Login(BaseModel):
    password: str


class Session(BaseModel):
    signed_in: bool


class Token(BaseModel):
    token: str


class TokenRequest(BaseModel):
    days: int = Field(default=30, ge=1, le=3650)


@router.post("/login", response_model=Session)
async def login(body: Login, response: Response, runtime: Runtime = Depends(runtime_of)) -> Session:
    if not password_matches(runtime.settings, body.password):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "wrong password")
    response.set_cookie(
        COOKIE,
        issue(runtime.settings),
        max_age=runtime.settings.session_days * 86400,
        httponly=True,
        samesite="lax",
        secure=runtime.settings.secure_cookies,
    )
    return Session(signed_in=True)


@router.post("/logout", response_model=Session)
async def logout(response: Response) -> Session:
    response.delete_cookie(COOKIE)
    return Session(signed_in=False)


@router.get("/session", response_model=Session)
async def session(request: Request, runtime: Runtime = Depends(runtime_of)) -> Session:
    return Session(signed_in=token_valid(runtime.settings, token_from(request)))


@router.post("/token", response_model=Token, dependencies=[Depends(require_user)])
async def token(body: TokenRequest | None = None, runtime: Runtime = Depends(runtime_of)) -> Token:
    return Token(token=issue(runtime.settings, (body or TokenRequest()).days))
