# Desktop app

The desktop app is Smart Lighting System in one install for Ubuntu and Windows. It carries the service and the console inside it, so it needs neither Docker nor a server, and it looks and works exactly like the console in a browser, because it is the same console.

## Install on Ubuntu

Install the .deb with apt. It also installs a udev rule that gives the signed-in user the USB light bar:

```
sudo apt install ./smart-lighting-system_0.1.0_amd64.deb
```

Open Smart Lighting System from the app grid. sudo apt remove smart-lighting-system removes it and keeps the data folder.

## Install on Windows

Run Smart-Lighting-System-Setup-0.1.0.exe. It installs for the current user without administrator rights and opens the app. The installer is not code signed, so SmartScreen asks first: choose More info, then Run anyway.

On the first start Windows Firewall asks about smart-lighting-service.exe. Allow it on private networks, because the Wi-Fi lights answer discovery on UDP port 4002 and the firewall drops those answers otherwise. The USB light bar needs no driver. Quit the vendor's SyncLight app and keep it from starting with Windows, because two programs writing to the bar overwrite each other.

## First start

There is no password to set. The app creates its own console password and session key on the first start and signs in by itself, and the lights appear within a minute, as with the server.

| What | Ubuntu | Windows |
|---|---|---|
| Lights, looks, schedules and automations | ~/.config/Smart Lighting System/lighting.db | %APPDATA%\Smart Lighting System\lighting.db |
| Generated password and session key | ~/.config/Smart Lighting System/credentials.json | %APPDATA%\Smart Lighting System\credentials.json |
| Service log | ~/.config/Smart Lighting System/logs/service.log | %APPDATA%\Smart Lighting System\logs\service.log |

## In the background

Closing the window keeps the app running in the tray, so schedules, automations and screen sync carry on; Quit in the tray menu stops it. Start at login in the same menu starts the app hidden in the tray at sign in. On Ubuntu the tray icon shows in the top bar through the AppIndicator extension, which Ubuntu turns on by default. Opening the app again while it runs brings its window back.

## Screen sync

The app shares the screen itself: Share this screen on the Screen sync page. On Ubuntu the system asks which screen to share; on Windows the app shares the main screen. The capture keeps running while the window is hidden in the tray. The screen agent in apps/screen-agent serves the server and is not needed with the app.

## Switching from the server

The app and the server must not run on the same computer at once. Both listen on UDP port 4002 for the lights' answers, and only one of them gets each answer. Stop the server first:

```
cd deploy/server
docker compose down
```

To bring the server's lights, looks, schedules and automations along, copy its database into the app's folder before the app's first start:

```
mkdir -p "$HOME/.config/Smart Lighting System"
docker run --rm -u "$(id -u):$(id -g)" -v smart-lighting-system-data:/data:ro -v "$HOME/.config/Smart Lighting System:/target" alpine:3.22 cp /data/lighting.db /target/lighting.db
```

Automation URLs then point at the app on 127.0.0.1, so callers on other devices cannot reach them, and API tokens made by the server stop working, because the app signs with its own key. The screen agent stays paired with the server; turn it off with apps/screen-agent/uninstall.sh.

## How it works

The app is an Electron shell, apps/desktop, around the console's static build and the service frozen with PyInstaller into one folder. On start the shell takes port 8761 on 127.0.0.1, or a free port when that one is taken, starts the service with the settings above, waits for its health check, signs in with the generated password and opens the console. Nothing listens beyond the computer, so phones and callers on other devices need the server. When the shell quits it closes the service's standard input, and the service stops the way it stops in a container, turning real-time mode off on every light it streamed to. If the service stops on its own, the shell starts it again, up to three times a minute.

## Build the installers

The desktop workflow builds the .deb on Ubuntu and the setup program on Windows for every change on main and keeps both as run artifacts for 14 days. Pushing a tag desktop-v followed by the version in apps/desktop/package.json publishes both on a GitHub release. scripts/build-desktop.sh does the work in four steps, console, service, check and package; AGENTS.md shows the containers that run it on Linux, and the Windows installer builds only on Windows.
