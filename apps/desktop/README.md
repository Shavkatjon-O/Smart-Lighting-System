# Desktop shell

The Electron shell that turns the console and the service into a desktop app for Ubuntu and Windows. docs/desktop.md covers installing and using the app; this folder holds only the shell.

## Layout

```
src/main.ts           single instance, window, tray, service start and restarts, sign in
src/service.ts        runs the frozen service, keeps its log and stops it by closing its input
src/session.ts        signs in with the generated password and trusts only the service origin
src/window.ts         the window, its saved place and links that open in the browser
src/capture.ts        answers the console's screen share request
src/tray.ts           tray menu with open, start at login and quit
src/autostart.ts      start at login, an autostart entry on Linux and a login item on Windows
src/*.ts              plain logic without Electron, tested by the *.test.ts beside it
electron-builder.yml  the .deb and the NSIS installer
resources/            the udev rule and the lines added to the .deb's install script
```

## Checks

```
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
```

## Build

scripts/build-desktop.sh builds the console, freezes the service into dist/smart-lighting-service, checks the frozen service and packages the installer into dist/installers. AGENTS.md shows the containers that run each step on Linux.

## Run from source

After the console and service steps, pnpm start opens the app with the console from apps/console/out and the service from dist/smart-lighting-service, keeping its data in the same folder as the installed app. Ubuntu 24.04 and newer refuse Chromium's sandbox for an Electron that is not installed, so start it there with pnpm start -- --no-sandbox.
