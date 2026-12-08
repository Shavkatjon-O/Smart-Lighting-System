# Screen agent

The screen agent is a small desktop program that lets the strip follow the screen. It keeps a WebSocket open to the service and does nothing else until the service asks for frames. While screen sync is on, it captures the screen, shrinks it to a tiny RGB image, 64 pixels wide by default, and streams it to the service, which maps the image to the segments of each light. When the service turns capture off, the agent closes the screen cast, so the screen sharing indicator of the desktop goes away.

## Requirements

The agent runs on the system Python 3 of a Linux desktop with the distribution's PyGObject, GStreamer and libsoup 3 bindings, and needs nothing from pip. On Ubuntu these come from the packages below; a desktop install usually has all of them.

```
sudo apt install python3-gi gir1.2-gstreamer-1.0 gir1.2-gst-plugins-base-1.0 gir1.2-soup-3.0 gstreamer1.0-pipewire gstreamer1.0-plugins-base gstreamer1.0-plugins-good gstreamer1.0-gl
```

On a Wayland session the agent captures through the ScreenCast portal of the desktop and PipeWire. It takes the frames in GPU memory and shrinks them on the graphics card before reading them back, which keeps the processor use low and keeps frames coming while a full-screen video or game is shown directly on the monitor; the desktop sends no frames from shared memory in that case. When the graphics stack cannot take GPU frames, the agent falls back to shared memory by itself. On an X11 session it reads the screen directly.

## Pair

Pairing signs in to the service once with the console password and stores a token that lasts ten years. Run it from this folder:

```
cd apps/screen-agent
/usr/bin/python3 -m screen_agent pair --server http://192.168.1.10:8760
```

The settings go to ~/.config/smart-lighting/screen-agent.json, readable only by you. The file holds the server address, the token, the name shown in the console, by default the host name followed by screen, and the screen selection of the desktop. Pair again with --name to choose another name. The token is never printed.

## Run

```
/usr/bin/python3 -m screen_agent run
```

The agent connects to the service and waits. When screen sync starts in the console, the service asks the agent for frames and the agent starts the capture. The first capture on Wayland opens the screen picker of the desktop once: choose the monitor and allow it, and keep the option to remember the selection if the dialog offers it. The agent saves the selection and later captures start without the dialog.

The agent writes one line to standard error for every change of state, such as connecting, capture on and off, and reconnecting. When the service is unreachable it retries after 1, 2, 5, 10 and then every 30 seconds. While the screen is locked or the computer sleeps, the capture stops and starts again a few seconds after the screen comes back. When the service refuses the token the agent exits with status 2; pair again.

The agent sends frames only while the service asks for them, at the requested rate, and repeats the latest frame once a second while the screen does not change. With --synthetic it streams a generated test pattern instead of the screen, which tries the service side without the portal.

## Test

```
/usr/bin/python3 -m screen_agent test --seconds 10
```

The test captures the screen for the given number of seconds without a server and prints the screen size, the image size, the frames per second, the average color of the last frame and the processor use. Move something on the screen while it runs: the desktop sends frames only when the screen changes. With --synthetic the test reads a generated 3440x1440 test pattern instead of the screen, which checks GStreamer without the portal; --synthetic-size and --synthetic-fps change the pattern.

## Install

```
./install.sh
```

The install script needs a paired agent. It writes the user service ~/.config/systemd/user/smart-lighting-screen-agent.service, which runs the agent from this checkout with the system Python, starts with the graphical session and restarts after a failure, then enables and starts it. Follow it with:

```
journalctl --user -u smart-lighting-screen-agent.service -f
```

Run install.sh again after moving the checkout.

## Uninstall

```
./uninstall.sh
```

The uninstall script stops, disables and removes the user service. The pairing stays in ~/.config/smart-lighting/screen-agent.json; delete the file to forget the token.

## Development

The modules that do not touch the desktop, such as the frame format, the messages, the settings file, pairing and the reconnect schedule, have unit tests that run without PyGObject. From the repository root:

```
docker run --rm -u $(id -u):$(id -g) -e HOME=/tmp -e UV_PROJECT_ENVIRONMENT=/tmp/venv -e UV_CACHE_DIR=/tmp/uv-cache -v $PWD:/repo -w /repo/apps/screen-agent ghcr.io/astral-sh/uv:python3.13-bookworm-slim sh -c "uv sync --frozen --all-packages && uv run --frozen ruff check . && uv run --frozen ruff format --check . && uv run --frozen pytest -q"
```
