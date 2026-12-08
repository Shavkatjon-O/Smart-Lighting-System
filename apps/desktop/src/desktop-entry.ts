function quoted(argument: string): string {
  if (/^[A-Za-z0-9_./=-]+$/.test(argument)) return argument
  return `"${argument.replace(/["`$\\]/g, (character) => `\\${character}`)}"`
}

export function desktopEntry(command: string[]): string {
  return [
    "[Desktop Entry]",
    "Type=Application",
    "Name=Smart Lighting System",
    "Comment=Control the lights of this home",
    `Exec=${command.map(quoted).join(" ")}`,
    "Icon=smart-lighting-system",
    "Terminal=false",
    "X-GNOME-Autostart-enabled=true",
    "",
  ].join("\n")
}
