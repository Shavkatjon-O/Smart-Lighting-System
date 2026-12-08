import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PASSWORD = "correct horse"
SESSION = "session-value"
TOKEN = "long-lived-token-value"


class Handler(BaseHTTPRequestHandler):
    requests: list[tuple[str, dict, str]] = []

    def log_message(self, format, *args):
        return None

    def answer(self, status: int, body: dict, headers: dict[str, str] | None = None) -> None:
        payload = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(payload)

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        body = json.loads(self.rfile.read(length) or b"{}")
        Handler.requests.append((self.path, body, self.headers.get("Cookie", "")))
        if self.path == "/api/auth/login":
            if body.get("password") != PASSWORD:
                self.answer(401, {"detail": "wrong password"})
                return
            self.answer(
                200,
                {"signed_in": True},
                {"Set-Cookie": f"sls_session={SESSION}; HttpOnly; Max-Age=2592000; Path=/; SameSite=lax"},
            )
            return
        if self.path == "/api/auth/token":
            if self.headers.get("Cookie") != f"sls_session={SESSION}":
                self.answer(401, {"detail": "sign in first"})
                return
            self.answer(200, {"token": TOKEN})
            return
        self.answer(404, {"detail": "not found"})


class FakeServer:
    def __enter__(self) -> "FakeServer":
        Handler.requests = []
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.requests = Handler.requests
        return self

    def __exit__(self, *exc) -> None:
        self.server.shutdown()
        self.server.server_close()
