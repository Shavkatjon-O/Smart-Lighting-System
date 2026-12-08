# Installation

This page runs the service as a server. The desktop app runs the same system on one Ubuntu or Windows computer without Docker; see [Desktop app](desktop.md).

## Run the service

The service and the console run in one container with host networking, because discovery sends multicast on the home network. The computer needs Docker and a place on the same network as the lights.

```
cd deploy/server
cp .env.example .env
docker compose up -d --build
docker compose logs -f lighting
```

Set SLS_ADMIN_PASSWORD and SLS_SECRET_KEY in .env before the first start; the service refuses to start without them. A long random value from openssl rand -hex 32 serves as the session key. Open http://127.0.0.1:8760 on the computer and sign in with the password.

To update, pull the repository and run docker compose up -d --build again. Lights, looks, schedules and automations live in the smart-lighting-system-data volume and survive updates.

## Open it on a phone

SLS_BIND lists the addresses the console listens on, separated by commas. Add the computer's LAN address, such as 127.0.0.1,192.168.1.10, and open http://192.168.1.10:8760 on the phone. The browser's Add to Home Screen installs the console as an app. Sharing a screen from the console works only over HTTPS or on the computer itself, because browsers allow screen sharing on secure pages only.

## Wi-Fi lights

Each light needs LAN Control switched on once in the vendor app, in the light's settings. The service scans every minute and adds every light that answers; the Scan button on the home page scans at once. A light on another subnet, or behind a router that drops multicast, joins by its address under Settings or through SLS_LAN_TARGETS. A light keeps its settings when the router gives it a new address.

## USB light bar

The container runs as an unprivileged user, so the computer first gives the plugdev group access to the light bar:

```
sudo cp deploy/server/udev/70-usb-light-bar.rules /etc/udev/rules.d/
sudo udevadm control --reload-rules
sudo udevadm trigger --subsystem-match=hidraw
```

Then set the bar's stable device path in .env and recreate the container:

```
SLS_LIGHT_BAR=/dev/input/by-id/usb-ROBOBLOQ_USBHID_0123456789-hidraw
```

```
docker compose up -d --force-recreate
```

The bar appears on the next scan. While SLS_LIGHT_BAR is set, the container starts only with the bar plugged in; leave it empty on a computer without one. On a computer that also has the vendor app, quit the app first, because it holds the device.
