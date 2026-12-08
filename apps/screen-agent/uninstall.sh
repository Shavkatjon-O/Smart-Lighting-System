#!/usr/bin/env bash
set -euo pipefail

config_home="${XDG_CONFIG_HOME:-$HOME/.config}"
unit_name="smart-lighting-screen-agent.service"
unit_file="$config_home/systemd/user/$unit_name"

systemctl --user disable --now "$unit_name" 2>/dev/null || true
rm -f "$unit_file"
systemctl --user daemon-reload
systemctl --user reset-failed "$unit_name" 2>/dev/null || true
echo "removed $unit_file"
echo "the pairing stays in $config_home/smart-lighting/screen-agent.json; delete it to forget the token"
