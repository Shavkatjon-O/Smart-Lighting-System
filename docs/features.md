# Features

## Control

- Power, brightness, any RGB color and white from 2000 K to 9000 K. The USB light bar mixes white from its RGB LEDs.
- Per-segment colors: paint each segment of a strip, fill gradients and rainbows, shift and reverse the pattern.
- 149 built-in scenes in 240 variants for the Wi-Fi strips, read from the vendor's public scene catalog and played on the strip.
- Music mode with the Wi-Fi strip's own microphone.
- Group actions on every light or a chosen set.

## Effects

Eighteen effects are rendered on the server and streamed to the lights at 20 frames per second: rainbow, color cycle, gradient, aurora, ocean, lava, candle, fire, breathe, twinkle, scanner, meteor, chase, heartbeat, police, strobe, a sunrise alarm that wakes from darkness to daylight over a set number of minutes, and a focus timer that fills the strip as time passes and blinks when the time is up. Every effect has its own parameters, such as colors, speed and duration.

## Screen sync

The lights follow what is on the screen while a film or a game plays, like an ambient backlight. A capture source sends a tiny live image of the screen, about 64 pixels wide, to the service over a WebSocket. The service maps screen regions to the segments of each light, averages them in linear light, raises the saturation a little, skips letterbox and pillarbox bars, smooths the result over time with a faster response on scene cuts, and streams real-time frames to the lights.

- Sources: the screen agent in apps/screen-agent, which runs on a Linux desktop and captures through the screen sharing portal and PipeWire on Wayland or directly on X11, and the console's Share this screen button, which works in any desktop browser.
- Layouts per light: columns for a strip along the back of a desk, under the screen or on top of the monitor, a frame for a strip around the back of the screen, or one average color.
- A light that gets an explicit command while syncing leaves the sync until it is started again, and a flash alert plays over the sync and lets it continue. When the source stops sending, the lights return to what they showed before.

## Looks

A look saves a light's state, such as a color, a segment pattern, an effect with its parameters or a scene, and applies it in one tap from the home page.

## Schedules

A schedule runs any action at a time of day on chosen weekdays, in the time zone set by SLS_TIMEZONE. Templates set up a sunrise alarm and lights off at night.

## Automations

Each automation has a secret URL. A POST to the URL runs its action, and a variant such as ?variant=failure runs another; an automation can restore the previous state after a number of seconds, and flash alerts always restore it. The console shows each URL, and templates cover a build result, a doorbell and a meeting. A CI job reports its result to the lights like this:

```
curl -fsS -X POST "$LIGHT_HOOK?variant=success"
curl -fsS -X POST "$LIGHT_HOOK?variant=failure"
```

The URL works wherever the service is reachable: on the home network by default, or through a VPN or reverse proxy that forwards /api/hooks.
