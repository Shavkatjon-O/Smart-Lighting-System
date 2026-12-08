#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
separator=":"
case "$(uname -s)" in
  Linux)
    platform=linux
    ;;
  MINGW* | MSYS* | CYGWIN*)
    platform=windows
    separator=";"
    root="$(cygpath -m "$root")"
    ;;
  *)
    echo "the desktop app builds on Linux and Windows" >&2
    exit 1
    ;;
esac
desktop="$root/apps/desktop"
service="$desktop/dist/smart-lighting-service"
executable="$service/smart-lighting-service"
if [ "$platform" = windows ]; then
  executable="$executable.exe"
fi

build_console() (
  cd "$root/apps/console"
  pnpm install --frozen-lockfile
  pnpm build
)

build_service() (
  cd "$root/services/api"
  uv sync --frozen --no-dev --no-editable --group desktop --package smart-lighting-api
  rm -rf "$service" "$desktop/dist/pyinstaller"
  uv run --frozen --no-sync pyinstaller --noconfirm --clean --log-level WARN \
    --name smart-lighting-service \
    --distpath "$desktop/dist" \
    --workpath "$desktop/dist/pyinstaller" \
    --specpath "$desktop/dist/pyinstaller" \
    --paths "$root/services/api" \
    --collect-submodules app \
    --collect-submodules light_adapters \
    --collect-submodules uvicorn \
    --collect-submodules alembic \
    --exclude-module alembic.testing \
    --hidden-import aiosqlite \
    --hidden-import sqlalchemy.dialects.sqlite.aiosqlite \
    --collect-data tzdata \
    --add-data "$root/services/api/alembic.ini${separator}." \
    --add-data "$root/services/api/migrations${separator}migrations" \
    "$root/services/api/app/standalone.py"
)

check_service() (
  cd "$root/services/api"
  uv run --frozen --no-sync python - "$executable" "$root/apps/console/out" <<'PY'
import http.cookiejar
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

executable, console = sys.argv[1], Path(sys.argv[2])
password = "check-password-for-the-frozen-service"
with socket.socket() as probe:
    probe.bind(("127.0.0.1", 0))
    port = probe.getsockname()[1]
origin = f"http://127.0.0.1:{port}"
jar = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def call(path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(origin + path, data=data, headers={"Content-Type": "application/json"})
    with jar.open(request, timeout=5) as response:
        return response.status, response.read()


with tempfile.TemporaryDirectory() as folder:
    environment = {key: value for key, value in os.environ.items() if not key.upper().startswith(("SLS_", "PYTHON"))}
    environment.update(
        SLS_BIND="127.0.0.1",
        SLS_PORT=str(port),
        SLS_ADMIN_PASSWORD=password,
        SLS_SECRET_KEY="check-secret-key-that-is-long-enough-0123456789",
        SLS_DATABASE_URL=f"sqlite+aiosqlite:///{(Path(folder) / 'lighting.db').as_posix()}",
    )
    if console.is_dir():
        environment["SLS_CONSOLE_DIR"] = str(console)
    process = subprocess.Popen([executable, "--exit-with-stdin"], stdin=subprocess.PIPE, cwd=folder, env=environment)
    health = None
    deadline = time.monotonic() + 90
    while health is None and time.monotonic() < deadline and process.poll() is None:
        try:
            health = json.loads(call("/api/health")[1])
        except OSError:
            time.sleep(0.5)
    checks = []
    if health is not None:
        checks.append(("health", health.get("status") == "ok"))
        checks.append(("sign in", call("/api/auth/login", {"password": password})[0] == 200))
        checks.append(("lights", isinstance(json.loads(call("/api/lights")[1]), list)))
        if console.is_dir():
            checks.append(("console", b"<html" in call("/")[1][:2000].lower()))
    if process.stdin is not None:
        process.stdin.close()
    try:
        code = process.wait(30)
    except subprocess.TimeoutExpired:
        process.kill()
        code = None
    checks.append(("clean stop", code == 0))
for name, passed in checks:
    print(f"{'ok' if passed else 'FAILED'} {name}")
if health is None or not all(passed for _, passed in checks):
    sys.exit("the frozen service failed its check")
PY
)

build_package() (
  cd "$desktop"
  pnpm install --frozen-lockfile
  pnpm build
  rm -rf "$desktop/dist/installers"
  if [ "$platform" = linux ]; then
    template="$(node -e '
      const path = require("node:path")
      const { createRequire } = require("node:module")
      const builder = createRequire(require.resolve("electron-builder/package.json"))
      console.log(path.join(path.dirname(builder.resolve("app-builder-lib/package.json")), "templates", "linux", "after-install.tpl"))
    ')"
    cat "$template" "$desktop/resources/after-install.sh" > "$desktop/dist/after-install.tpl"
    pnpm exec electron-builder --linux deb --x64 --publish never
  else
    pnpm exec electron-builder --win nsis --x64 --publish never
  fi
  find "$desktop/dist/installers" -maxdepth 1 -type f \( -name "*.deb" -o -name "*.exe" \) -print
)

steps=("$@")
if [ ${#steps[@]} -eq 0 ]; then
  steps=(console service check package)
fi
for step in "${steps[@]}"; do
  case "$step" in
    console) build_console ;;
    service) build_service ;;
    check) check_service ;;
    package) build_package ;;
    *)
      echo "unknown step $step; the steps are console, service, check and package" >&2
      exit 1
      ;;
  esac
done
