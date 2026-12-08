# Configuration

The service reads its settings from deploy/server/.env. deploy/server/.env.example lists every setting in groups.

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
| SLS_COMMAND_GAP | Seconds between two commands to one Wi-Fi light | 0.12 |
| SLS_FRAME_GAP | Seconds between two real-time frames to one Wi-Fi light | 0.03 |
| SLS_USB_DEVICES | Device paths searched for USB light bars, comma separated globs; empty switches USB off | /dev/hidraw* |
| SLS_USB_COMMAND_GAP | Seconds between two commands to one USB light bar | 0.01 |
| SLS_USB_FRAME_GAP | Seconds between two frame packets to one USB light bar | 0.003 |
| SLS_LIGHT_BAR | Host path of the USB light bar that compose passes into the container | none |
| SLS_LIGHT_BAR_GROUP | Host group id that owns the USB light bar | 46 |
| SLS_TIMEZONE | Time zone of schedules | UTC |
| SLS_CLOUD_API_KEY | Vendor cloud API key, reserved for cloud features | none |

The container finds the light bar at /dev/light-bar, which is why deploy/server/.env.example sets SLS_USB_DEVICES to that path.
