# Smart Lighting System

Smart Lighting System is a self-hosted controller for Wi-Fi smart lights on a home network. It finds the lights by itself, controls them directly over the local network without the vendor cloud, and adds what the vendor app does not have: effects rendered by the server and streamed to the strip in real time, schedules that run on your own machine, webhook automations that any script or service can call, and saved looks. A web console that installs as an app on a phone drives all of it.

## Features

### Control

- Power, brightness, any RGB color and white from 2000 K to 9000 K.
- Per-segment colors: paint each of the strip's segments, fill gradients and rainbows.
- 149 built-in vendor scenes in 240 variants for the H619A, read from the vendor's public scene catalog and played on the strip.
- Music mode with the strip's own microphone.
- Group actions on every light or a chosen set.

### Effects

Eighteen effects rendered on the server and streamed to the strip at 20 frames per second: rainbow, color cycle, gradient, aurora, ocean, lava, candle, fire, breathe, twinkle, scanner, meteor, chase, heartbeat, police, strobe, a sunrise alarm that wakes from darkness to daylight over a set number of minutes, and a focus timer that fills the strip as time passes and blinks when the time is up. Every effect has its own parameters, such as colors, speed and duration.

### Screen sync

The strip follows what is on the screen while a film or a game plays, like an ambient backlight. A capture source sends a tiny live image of the screen, about 64 pixels wide, to the service over a WebSocket; the service maps screen regions to the strip's segments, averages them in linear light, raises the saturation a little, skips letterbox and pillarbox bars, smooths the result over time with a faster response on scene cuts, and streams real-time frames to the lights.

- Sources: the screen agent in apps/screen-agent, which runs on a Linux desktop and captures through the screen sharing portal and PipeWire on Wayland or directly on X11, and the console's Share this screen button, which works in any desktop browser.
- Layouts per light: columns for a strip running along the back of a desk or under the screen, a frame for a strip around the back of the screen, or one average color.
- A light that gets an explicit command while syncing leaves the sync until it is started again, and a flash alert plays over the sync and lets it continue. When the source stops sending, the lights return to what they showed before.

### Looks, schedules and automations

- Looks save a light's state, such as a color, a segment pattern, an effect with its parameters or a scene, and apply it in one tap.
- Schedules run any action at a time of day on chosen weekdays, in the configured time zone.
- Automations give each rule a secret URL. A POST to the URL runs its action, and a variant such as ?variant=failure runs another; an automation can restore the previous state after a number of seconds. Flash alerts always restore the previous state.

### Console

The console lists the lights with live state over a websocket, and has pages for color, white, segments, effects, scenes and music per light, and for looks, schedules, automations and settings. It installs on a phone as a standalone app.

## Supported lights

| Model | Name | Segments | Real-time effects | Scenes |
|---|---|---|---|---|
| H619A to H619E, H619Z | RGBIC Pro Strip Lights | 15 | yes | yes |
| H6199 | DreamView T1 TV Backlight | 15 | yes | yes |
| H61A0 to H61A3 | RGBIC Neon Rope Light | 15 | yes | yes |
| H6163 | RGBIC Strip Lights | 15 | yes | yes |
| Other LAN models | Light | 0 | no | no |

Any light that answers the vendor's LAN protocol works for power, brightness, color and white. The segment count of a light can be changed in its settings.

## How it talks to the lights

The lights speak a JSON protocol over UDP once LAN Control is switched on for each light in the vendor app. The service sends a scan to the multicast group 239.255.255.250 on port 4001, the lights answer on port 4002, and commands go to each light on port 4003. Besides the documented power, brightness, color and status commands, the service uses two commands the vendor app relies on: one streams real-time frames of segment colors for effects, and one carries the 20-byte Bluetooth command packets of the light over the network for segment colors, scenes and music mode. Discovery runs every minute and follows a light by its device id, so a new address from the router changes nothing.

## Run it

The service runs in one container with host networking, because discovery needs multicast on the home network.

```
cd deploy/server
cp .env.example .env
docker compose up -d --build
docker compose logs -f lighting
```

Set SLS_ADMIN_PASSWORD and SLS_SECRET_KEY in .env first. SLS_BIND lists the addresses the console listens on, separated by commas; add the machine's LAN address to reach it from a phone. Open http://<address>:8760 and sign in with the password.

## Configuration

| Variable | Meaning | Default |
|---|---|---|
| SLS_BIND | Addresses the web server listens on, comma separated | 127.0.0.1 |
| SLS_PORT | Web server port | 8760 |
| SLS_PUBLIC_URL | Base of the automation URLs shown in the console | http://127.0.0.1:8760 |
| SLS_ADMIN_PASSWORD | Console password | none, required |
| SLS_SECRET_KEY | Session signing key | none, required |
| SLS_SESSION_DAYS | Days a sign-in lasts | 30 |
| SLS_SECURE_COOKIES | Send the session cookie over HTTPS only | false |
| SLS_LAN_BIND | Address of the UDP socket that receives light replies | 0.0.0.0 |
| SLS_LAN_INTERFACE | Address of the interface that sends the multicast scan | system default |
| SLS_LAN_TARGETS | Light addresses also scanned directly, comma separated | none |
| SLS_DISCOVERY_INTERVAL | Seconds between scans | 60 |
| SLS_POLL_INTERVAL | Seconds between status reads | 15 |
| SLS_COMMAND_GAP | Seconds between two commands to one light | 0.12 |
| SLS_FRAME_GAP | Seconds between two real-time frames to one light | 0.03 |
| SLS_TIMEZONE | Time zone of schedules | UTC |
| SLS_CLOUD_API_KEY | Vendor cloud API key, reserved for cloud features | none |

## Automations from other systems

Every automation shows its URL in the console. A CI job can report its result to the strip:

```
curl -fsS -X POST "$LIGHT_HOOK?variant=success"
curl -fsS -X POST "$LIGHT_HOOK?variant=failure"
```

The URL is reachable wherever the service is: on the home network by default, or through a VPN or reverse proxy that forwards /api/hooks.

## Development

The host needs only Docker. Lint and test the service and the protocol package from the repository root:

```
docker run --rm -u $(id -u):$(id -g) -e HOME=/tmp -e UV_PROJECT_ENVIRONMENT=/tmp/venv -e UV_CACHE_DIR=/tmp/uv-cache -v $PWD:/repo -w /repo/services/api ghcr.io/astral-sh/uv:python3.13-bookworm-slim sh -c "uv sync --frozen --all-packages && uv run --frozen ruff check . ../../packages/light-adapters && uv run --frozen ruff format --check . ../../packages/light-adapters && uv run --frozen pytest -q && cd ../../packages/light-adapters && uv run --frozen pytest -q"
```

apps/console/README.md has the console's commands. scripts/export-openapi.sh writes services/api/openapi.json after a route or schema changes.

## Layout

```
apps/console              web console, Next.js static export
apps/screen-agent         desktop agent that streams the screen for screen sync
services/api              FastAPI service: lights, effects, looks, schedules, automations, scenes, screen sync
services/api/migrations   Alembic migrations
packages/light-adapters   LAN protocol, packet builders and model catalog
deploy/server             compose file and environment example
scripts                   repository scripts
```
