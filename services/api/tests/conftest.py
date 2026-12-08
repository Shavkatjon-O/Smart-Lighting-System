import base64

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import create_app
from light_adapters import Color, DiscoveredLight, LightState

PASSWORD = "example-password"


class FakeTransport:
    def __init__(self) -> None:
        self.sent: list[tuple[str, str, object]] = []
        self.lights = [
            DiscoveredLight(
                device_id="AA:BB:CC:DD:EE:FF:00:11",
                model="H619A",
                address="192.168.1.50",
                versions={"bleVersionSoft": "2.07.01"},
            )
        ]
        self.status_reply: LightState | None = LightState(on=True, brightness=50, color=None, kelvin=2000)

    async def start(self) -> None:
        return None

    async def close(self) -> None:
        return None

    async def scan(self, timeout: float = 3.0, targets=()) -> list[DiscoveredLight]:
        self.sent.append(("*", "scan", list(targets)))
        return list(self.lights)

    async def status(self, address: str, timeout: float = 1.5) -> LightState | None:
        self.sent.append((address, "devStatus", None))
        return self.status_reply

    async def power(self, address: str, on: bool) -> None:
        self.sent.append((address, "turn", on))

    async def brightness(self, address: str, percent: int) -> None:
        self.sent.append((address, "brightness", percent))

    async def color(self, address: str, color: Color, frame: bool = False) -> None:
        self.sent.append((address, "colorwc", color.hex()))

    async def kelvin(self, address: str, kelvin: int) -> None:
        self.sent.append((address, "kelvin", kelvin))

    async def segments(self, address: str, colors) -> None:
        self.sent.append((address, "segments", [color.hex() for color in colors]))

    async def pt_real(self, address: str, commands) -> None:
        self.sent.append((address, "ptReal", [base64.b64encode(item).decode() for item in commands]))

    async def realtime(self, address: str, on: bool) -> None:
        self.sent.append((address, "realtime", on))

    async def frame(self, address: str, colors, blend: bool = False) -> None:
        self.sent.append((address, "frame", len(colors)))

    def commands(self, name: str) -> list[object]:
        return [value for _, command_name, value in self.sent if command_name == name]


@pytest.fixture
def settings(tmp_path, monkeypatch) -> Settings:
    url = f"sqlite+aiosqlite:///{tmp_path}/lighting.db"
    monkeypatch.setenv("SLS_DATABASE_URL", url)
    get_settings.cache_clear()
    config = Config("alembic.ini")
    command.upgrade(config, "head")
    get_settings.cache_clear()
    return Settings(
        database_url=url,
        admin_password=PASSWORD,
        secret_key="test-secret-key-with-enough-length-0123456789",
        public_url="http://lights.example",
        timezone="Asia/Tashkent",
        _env_file=None,
    )


@pytest.fixture
def fake() -> FakeTransport:
    return FakeTransport()


@pytest.fixture
def client(settings, fake):
    application = create_app(settings, transport=fake, workers=False)
    with TestClient(application) as test_client:
        yield test_client


@pytest.fixture
def signed_in(client):
    response = client.post("/api/auth/login", json={"password": PASSWORD})
    assert response.status_code == 200
    return client


@pytest.fixture
def light(signed_in):
    response = signed_in.post("/api/lights/scan")
    assert response.status_code == 200
    return response.json()["lights"][0]
