# Development

The host needs only Docker. AGENTS.md lists the commands that lint and test the service, the protocol package and the console, and the rules every change follows. scripts/export-openapi.sh writes services/api/openapi.json after a route or schema changes, because the console is built against it.

## Layout

```
apps/console              web console, Next.js static export
apps/desktop              Electron shell of the desktop app for Ubuntu and Windows
apps/screen-agent         desktop agent that streams the screen for screen sync
services/api              FastAPI service: lights, effects, looks, schedules, automations, scenes, screen sync
services/api/migrations   Alembic migrations
packages/light-adapters   Wi-Fi and USB protocols, packet builders and model catalog
deploy/server             compose file, udev rule and environment example
docs                      documentation and screenshots
scripts                   repository scripts, including the desktop app build
```

## How the pieces fit

The service keeps every light in a controller that owns its live state and any running effect. The controller sends commands through one transport that picks the Wi-Fi or the USB protocol by the light's address: Wi-Fi lights have a network address, and USB light bars a device path. Effects and screen sync render frames on the server and stream them through the same transport. The console talks to the service over its REST API and receives live state over a WebSocket.

The desktop app adds no logic of its own: its shell starts the same service, frozen with PyInstaller, on 127.0.0.1 and shows the same console in its window. The USB transport reaches the light bar through hidraw on Linux and hidapi on Windows behind one small device interface, so the protocol code is shared.
