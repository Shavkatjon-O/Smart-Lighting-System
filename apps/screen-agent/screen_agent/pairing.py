import json
import urllib.error
import urllib.parse
import urllib.request
from http.cookies import CookieError, SimpleCookie

SESSION_COOKIE = "sls_session"
TOKEN_DAYS = 3650

TIMEOUT = 15


class PairingError(Exception):
    pass


def normalize_server(url: str) -> str:
    text = url.strip()
    if "://" not in text:
        text = f"http://{text}"
    parts = urllib.parse.urlsplit(text)
    if parts.scheme not in ("http", "https") or not parts.netloc:
        raise PairingError(f"{url} is not an http or https address")
    return urllib.parse.urlunsplit((parts.scheme, parts.netloc, parts.path.rstrip("/"), "", ""))


def post_json(url: str, body: dict, headers: dict[str, str] | None = None) -> tuple[dict, list[str]]:
    request = urllib.request.Request(
        url,
        data=json.dumps(body).encode(),
        method="POST",
        headers={"Content-Type": "application/json", "Accept": "application/json", **(headers or {})},
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
            payload = response.read()
            cookies = response.headers.get_all("Set-Cookie") or []
    except urllib.error.HTTPError as error:
        raise PairingError(describe_http_error(error)) from error
    except (urllib.error.URLError, OSError) as error:
        reason = getattr(error, "reason", error)
        raise PairingError(f"cannot reach {url}: {reason}") from error
    try:
        data = json.loads(payload)
    except ValueError as error:
        raise PairingError(f"{url} did not answer with JSON") from error
    if not isinstance(data, dict):
        raise PairingError(f"{url} did not answer with a JSON object")
    return data, cookies


def describe_http_error(error: urllib.error.HTTPError) -> str:
    if error.code == 401:
        return "the server refused the password"
    return f"the server answered {error.code} {error.reason}"


def session_cookie(headers: list[str]) -> str:
    for header in headers:
        cookie = SimpleCookie()
        try:
            cookie.load(header)
        except CookieError:
            continue
        if SESSION_COOKIE in cookie and cookie[SESSION_COOKIE].value:
            return cookie[SESSION_COOKIE].value
    raise PairingError("the server did not set a session cookie")


def login(server: str, password: str) -> str:
    data, cookies = post_json(f"{server}/api/auth/login", {"password": password})
    if data.get("signed_in") is False:
        raise PairingError("the server refused the password")
    return session_cookie(cookies)


def issue_token(server: str, session: str, days: int = TOKEN_DAYS) -> str:
    data, _ = post_json(f"{server}/api/auth/token", {"days": days}, {"Cookie": f"{SESSION_COOKIE}={session}"})
    token = data.get("token")
    if not isinstance(token, str) or not token:
        raise PairingError("the server did not return a token")
    return token


def pair(server: str, password: str) -> str:
    return issue_token(server, login(server, password))
