FROM node:24-alpine AS console

ENV COREPACK_HOME=/tmp/corepack

WORKDIR /console

COPY apps/console/package.json apps/console/pnpm-lock.yaml apps/console/pnpm-workspace.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile

COPY apps/console ./
RUN pnpm build

FROM ghcr.io/astral-sh/uv:python3.13-bookworm-slim AS build

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    UV_PROJECT_ENVIRONMENT=/opt/venv

WORKDIR /workspace

COPY pyproject.toml uv.lock ./
COPY services/api/pyproject.toml services/api/
COPY packages/light-adapters packages/light-adapters
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-editable --package smart-lighting-api --no-install-project

FROM python:3.13-slim-bookworm

ARG REVISION=unknown
LABEL org.opencontainers.image.title="smart-lighting-system" \
      org.opencontainers.image.description="Smart Lighting System service and console" \
      org.opencontainers.image.revision="${REVISION}"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:${PATH}" \
    SLS_DATABASE_URL=sqlite+aiosqlite:////data/lighting.db \
    SLS_CONSOLE_DIR=/app/console

COPY --from=build /opt/venv /opt/venv

WORKDIR /app

COPY services/api/alembic.ini ./
COPY services/api/migrations ./migrations
COPY services/api/app ./app
COPY --from=console /console/out ./console

RUN groupadd --system --gid 10001 lighting \
    && useradd --system --uid 10001 --gid lighting --no-create-home --shell /usr/sbin/nologin lighting \
    && mkdir -p /data \
    && chown lighting:lighting /data

USER lighting

EXPOSE 8760

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import json, os, urllib.request; port = os.environ.get('SLS_PORT', '8760'); host = os.environ.get('SLS_BIND', '127.0.0.1').split(',')[0]; json.load(urllib.request.urlopen(f'http://{host}:{port}/api/health', timeout=4))"

CMD ["sh", "-c", "alembic upgrade head && exec python -m app.serve"]
