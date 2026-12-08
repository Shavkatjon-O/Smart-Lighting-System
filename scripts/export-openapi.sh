#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"

docker run --rm -u "$(id -u):$(id -g)" \
  -e HOME=/tmp -e UV_PROJECT_ENVIRONMENT=/tmp/venv -e UV_CACHE_DIR=/tmp/uv-cache \
  -v "$root:/repo" -w /repo/services/api \
  ghcr.io/astral-sh/uv:python3.13-bookworm-slim \
  sh -c 'uv sync -q --frozen --all-packages && uv run --frozen python - <<PY
import json

from app.main import app

with open("openapi.json", "w") as handle:
    json.dump(app.openapi(), handle, indent=2, sort_keys=True)
    handle.write("\n")
PY'

echo "wrote services/api/openapi.json"
