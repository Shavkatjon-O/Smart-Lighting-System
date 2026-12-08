# Smart Lighting System

Smart Lighting System runs every light in a home from one self-hosted app. It finds Wi-Fi light strips on the home network and USB light bars plugged into the computer it runs on, and drives them directly, with no vendor app and no cloud account. On top of plain control it adds effects streamed live to the lights, lights that follow the screen while a film or a game plays, saved looks, schedules and automations that other systems can trigger. The console works in any browser and installs on a phone as an app, and the desktop app for Ubuntu and Windows carries the whole system in one install, without Docker.

![Effects for the USB light bar](docs/screenshots/light-effects.png)

## What it does

- **Control** - power, brightness, any color and white from 2000 K to 9000 K, for one light or every light at once.
- **Segments** - a color for each part of a strip, painted by hand or filled with gradients and rainbows.
- **Effects** - eighteen animations rendered by the server and streamed to the lights in real time, from rainbow, aurora and candle to a sunrise alarm and a focus timer.
- **Scenes and music** - the built-in scenes and the music mode of the Wi-Fi strips.
- **Screen sync** - the lights follow the colors on the screen while a film or a game plays, fed by a small desktop agent, a screen shared from the browser or the desktop app.
- **Looks** - what a light shows, saved and brought back with one tap.
- **Schedules** - any action at a time of day on chosen weekdays, such as a sunrise on weekday mornings.
- **Automations** - a secret URL per rule that a build server, a doorbell or a script calls to flash or change the lights.

![Built-in scenes of a Wi-Fi strip](docs/screenshots/scenes.png)

![Screen sync settings](docs/screenshots/screen-sync.png)

![The console on a phone](docs/screenshots/phone.png)

## Supported lights

| Light | Connection | Segments | Effects and screen sync | Scenes and music |
|---|---|---|---|---|
| RGBIC Pro Strip Lights, H619A to H619E and H619Z | Wi-Fi | 15 | yes | yes |
| DreamView T1 TV Backlight, H6199 | Wi-Fi | 15 | yes | yes |
| RGBIC Neon Rope Light, H61A0 to H61A3 | Wi-Fi | 15 | yes | yes |
| RGBIC Strip Lights, H6163 | Wi-Fi | 15 | yes | yes |
| Other lights with LAN Control | Wi-Fi | none | no | no |
| SyncLight monitor light bar | USB | 15 | yes | no |

## Get started

On a computer of its own, the desktop app is the quickest start: the .deb on Ubuntu or the setup program on Windows, with nothing to configure. [Desktop app](docs/desktop.md) covers installing it and moving over from the server.

To serve the whole home, phones included, the service runs in Docker on a Linux computer on the same network as the lights:

```
cd deploy/server
cp .env.example .env
docker compose up -d --build
```

Set a console password and a session key in .env first, then open http://<computer>:8760 and sign in. The lights appear on their own within a minute.

## Documentation

- [Desktop app](docs/desktop.md) - installing the app on Ubuntu and Windows, running it in the background and moving over from the server.
- [Installation](docs/installation.md) - running the service, opening it on a phone, and preparing Wi-Fi lights and the USB light bar.
- [Features](docs/features.md) - effects, screen sync, looks, schedules and automations in detail.
- [Configuration](docs/configuration.md) - every setting in .env.
- [How it talks to the lights](docs/lights.md) - the local network protocol of the Wi-Fi strips and the USB protocol of the light bar.
- [Development](docs/development.md) - repository layout and checks.
- [Screen agent](apps/screen-agent/README.md) - the desktop program that feeds screen sync.
- [Console](apps/console/README.md) - the web console.
- [Desktop shell](apps/desktop/README.md) - the Electron shell of the desktop app.
