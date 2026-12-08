import json
import os
import socket
from collections.abc import Mapping
from dataclasses import asdict, dataclass, replace
from pathlib import Path

FOLDER = "smart-lighting"
FILENAME = "screen-agent.json"


class ConfigError(Exception):
    pass


@dataclass(frozen=True)
class AgentConfig:
    server: str
    token: str
    name: str
    restore_token: str | None = None

    def with_restore_token(self, restore_token: str | None) -> "AgentConfig":
        return replace(self, restore_token=restore_token)


def config_path(environ: Mapping[str, str] = os.environ, home: Path | None = None) -> Path:
    base = environ.get("XDG_CONFIG_HOME", "")
    folder = Path(base) if base and Path(base).is_absolute() else (home or Path.home()) / ".config"
    return folder / FOLDER / FILENAME


def default_name(hostname: str | None = None) -> str:
    return f"{hostname or socket.gethostname()} screen"


def load(path: Path) -> AgentConfig:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as error:
        raise ConfigError(f"{path} does not exist, pair the agent first") from error
    except (OSError, ValueError) as error:
        raise ConfigError(f"cannot read {path}: {error}") from error
    if not isinstance(data, dict):
        raise ConfigError(f"{path} does not hold a JSON object")
    server, token, name = data.get("server"), data.get("token"), data.get("name")
    if not isinstance(server, str) or not server or not isinstance(token, str) or not token:
        raise ConfigError(f"{path} has no server or token, pair the agent again")
    restore_token = data.get("restore_token")
    if not isinstance(restore_token, str) or not restore_token:
        restore_token = None
    if not isinstance(name, str) or not name:
        name = default_name()
    return AgentConfig(server=server, token=token, name=name, restore_token=restore_token)


def save(path: Path, config: AgentConfig) -> None:
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    temporary = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
            json.dump(asdict(config), handle, indent=2)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.chmod(temporary, 0o600)
        os.replace(temporary, path)
    except BaseException:
        temporary.unlink(missing_ok=True)
        raise
