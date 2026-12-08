# How it talks to the lights

## Wi-Fi strips

The strips speak a JSON protocol over UDP once LAN Control is switched on for each light in the vendor app. The service sends a scan to the multicast group 239.255.255.250 on port 4001, the lights answer on port 4002, and commands go to each light on port 4003. Besides the documented power, brightness, color and status commands, the service uses two commands the vendor app relies on: one streams real-time frames of segment colors for effects and screen sync, and one carries the 20-byte Bluetooth command packets of the light over the network for segment colors, scenes and music mode. A light drops commands that arrive back to back, so commands to one light are spaced by SLS_COMMAND_GAP. Discovery follows a light by its device id, so a new address from the router changes nothing.

## USB light bar

The SyncLight bar is a USB HID device, vendor 1a86 and product fe07. Its first interface takes 64-byte reports; the second is a keyboard for the bar's touch buttons and is left alone.

- Commands start with RB, the packet length, a sequence number and an action, and end with the sum of all bytes. The service uses the actions for device info, brightness, a persistent color and off.
- Colors travel as sections of start LED, red, green and blue, and end LED. A persistent command paints the bar and stays until the next one; streaming commands with an SC header and a two-byte length carry real-time frames for effects and screen sync.
- The bar ignores a packet split over two reports, so a frame goes out as several streaming packets of at most 11 sections, a few milliseconds apart.
- Device info carries the LED count, the brightness, the firmware version and a unique id. The id becomes the light's device id, so the bar keeps its settings on another USB port.
- The bar reports no power state, so the service tracks it from its own commands. Turning the bar on repaints the last color or segment pattern, and when an effect or screen sync stops, the bar returns to that pattern by itself.
