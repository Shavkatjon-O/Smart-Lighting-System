import json
import stat
from pathlib import Path

import pytest

from screen_agent.config import AgentConfig, ConfigError, config_path, default_name, load, save


def test_path_uses_an_absolute_xdg_config_home(tmp_path):
    assert config_path({"XDG_CONFIG_HOME": str(tmp_path)}) == tmp_path / "smart-lighting" / "screen-agent.json"


def test_path_ignores_a_relative_xdg_config_home(tmp_path):
    path = config_path({"XDG_CONFIG_HOME": "relative"}, home=tmp_path)
    assert path == tmp_path / ".config" / "smart-lighting" / "screen-agent.json"


def test_path_defaults_to_the_home_config_folder(tmp_path):
    assert config_path({}, home=tmp_path) == tmp_path / ".config" / "smart-lighting" / "screen-agent.json"


def test_default_name():
    assert default_name("desk") == "desk screen"


def test_save_writes_a_private_file(tmp_path):
    path = tmp_path / "smart-lighting" / "screen-agent.json"
    config = AgentConfig(server="http://192.168.1.10:8760", token="secret", name="desk screen")
    save(path, config)
    assert stat.S_IMODE(path.stat().st_mode) == 0o600
    assert stat.S_IMODE(path.parent.stat().st_mode) == 0o700
    assert json.loads(path.read_text()) == {
        "server": "http://192.168.1.10:8760",
        "token": "secret",
        "name": "desk screen",
        "restore_token": None,
    }
    assert [entry.name for entry in path.parent.iterdir()] == ["screen-agent.json"]


def test_save_and_load_round_trip(tmp_path):
    path = tmp_path / "screen-agent.json"
    config = AgentConfig(server="http://192.168.1.10:8760", token="secret", name="desk screen", restore_token="abc")
    save(path, config)
    assert load(path) == config
    save(path, config.with_restore_token(None))
    assert load(path).restore_token is None
    assert stat.S_IMODE(path.stat().st_mode) == 0o600


def test_load_of_a_missing_file_asks_for_pairing(tmp_path):
    with pytest.raises(ConfigError, match="pair"):
        load(tmp_path / "missing.json")


@pytest.mark.parametrize("content", ["not json", "[]", '{"server": "http://192.168.1.10:8760"}', '{"token": "x"}'])
def test_load_rejects_incomplete_files(tmp_path, content):
    path = tmp_path / "screen-agent.json"
    path.write_text(content)
    with pytest.raises(ConfigError):
        load(path)


def test_load_fills_in_a_missing_name(tmp_path):
    path = Path(tmp_path) / "screen-agent.json"
    path.write_text(json.dumps({"server": "http://192.168.1.10:8760", "token": "x", "restore_token": ""}))
    config = load(path)
    assert config.name.endswith(" screen")
    assert config.restore_token is None
