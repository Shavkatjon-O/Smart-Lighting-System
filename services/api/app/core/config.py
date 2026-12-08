from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SLS_", env_file=".env", extra="ignore")

    bind: str = "127.0.0.1"
    port: int = 8760
    public_url: str = "http://127.0.0.1:8760"

    admin_password: str = Field(default="", repr=False)
    secret_key: str = Field(default="", repr=False)
    session_days: int = 30
    secure_cookies: bool = False

    database_url: str = "sqlite+aiosqlite:///./data/lighting.db"
    console_dir: Path | None = None

    lan_bind: str = "0.0.0.0"
    lan_interface: str | None = None
    lan_targets: str = ""
    discovery_interval: float = 60.0
    poll_interval: float = 15.0
    command_gap: float = 0.12
    frame_gap: float = 0.03

    usb_devices: str = "/dev/hidraw*"
    usb_command_gap: float = 0.01
    usb_frame_gap: float = 0.003

    timezone: str = "UTC"

    cloud_api_key: str = Field(default="", repr=False)
    scene_library_url: str = "https://app2.govee.com/appsku/v1/light-effect-libraries"

    def bind_addresses(self) -> list[str]:
        return [part.strip() for part in self.bind.split(",") if part.strip()]

    def usb_paths(self) -> list[str]:
        return [part.strip() for part in self.usb_devices.split(",") if part.strip()]

    def target_addresses(self) -> list[str]:
        return [part.strip() for part in self.lan_targets.split(",") if part.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
