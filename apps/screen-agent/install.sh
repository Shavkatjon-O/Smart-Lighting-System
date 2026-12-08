#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")" && pwd)"
config_home="${XDG_CONFIG_HOME:-$HOME/.config}"
unit_name="smart-lighting-screen-agent.service"
unit_dir="$config_home/systemd/user"
config_file="$config_home/smart-lighting/screen-agent.json"

if [ ! -f "$config_file" ]; then
  echo "pair the agent first: cd $root && /usr/bin/python3 -m screen_agent pair --server http://<address>:8760" >&2
  exit 1
fi

if ! (cd "$root" && /usr/bin/python3 -c "import screen_agent.bindings"); then
  echo "the system Python lacks PyGObject, GStreamer or libsoup 3 introspection data" >&2
  exit 1
fi

working_dir="${root//%/%%}"
mkdir -p "$unit_dir"
cat > "$unit_dir/$unit_name" <<UNIT
[Unit]
Description=Smart Lighting System screen agent
PartOf=graphical-session.target
After=graphical-session.target

[Service]
Type=simple
WorkingDirectory=$working_dir
ExecStart=/usr/bin/python3 -m screen_agent run
Restart=on-failure
RestartSec=5
RestartPreventExitStatus=2

[Install]
WantedBy=graphical-session.target
UNIT

systemctl --user daemon-reload
systemctl --user enable --now "$unit_name"
echo "installed $unit_dir/$unit_name"
echo "follow it with: journalctl --user -u $unit_name -f"
