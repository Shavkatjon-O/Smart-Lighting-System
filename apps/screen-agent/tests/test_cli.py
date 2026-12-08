import json
import stat

import pytest

from screen_agent import cli
from tests.fakeserver import PASSWORD, TOKEN, FakeServer


def test_pair_writes_the_config_and_never_prints_the_token(tmp_path, monkeypatch, capsys):
    path = tmp_path / "config" / "screen-agent.json"
    monkeypatch.setattr(cli.getpass, "getpass", lambda prompt: PASSWORD)
    with FakeServer() as server:
        status = cli.main(["--config", str(path), "pair", "--server", server.url + "/", "--name", "Desk screen"])
    assert status == 0
    saved = json.loads(path.read_text())
    assert saved == {"server": server.url, "token": TOKEN, "name": "Desk screen", "restore_token": None}
    assert stat.S_IMODE(path.stat().st_mode) == 0o600
    output = capsys.readouterr()
    assert TOKEN not in output.out + output.err
    assert "paired with" in output.out


def test_pair_keeps_an_earlier_screen_selection(tmp_path, monkeypatch):
    path = tmp_path / "screen-agent.json"
    path.write_text(json.dumps({"server": "http://127.0.0.1:1", "token": "old", "name": "a", "restore_token": "r1"}))
    monkeypatch.setattr(cli.getpass, "getpass", lambda prompt: PASSWORD)
    with FakeServer() as server:
        assert cli.main(["--config", str(path), "pair", "--server", server.url]) == 0
    saved = json.loads(path.read_text())
    assert saved["token"] == TOKEN
    assert saved["restore_token"] == "r1"
    assert saved["name"].endswith(" screen")


def test_pair_with_a_wrong_password_writes_nothing(tmp_path, monkeypatch, capsys):
    path = tmp_path / "screen-agent.json"
    monkeypatch.setattr(cli.getpass, "getpass", lambda prompt: "wrong")
    with FakeServer() as server:
        assert cli.main(["--config", str(path), "pair", "--server", server.url]) == 1
    assert not path.exists()
    assert "refused the password" in capsys.readouterr().err


def test_test_command_options():
    args = cli.build_parser().parse_args(["test", "--seconds", "5", "--synthetic", "--synthetic-size", "1920x1080"])
    assert args.seconds == 5.0
    assert args.width == 64
    assert args.fps == 30
    spec = cli.synthetic_spec(args)
    assert (spec.kind, spec.width, spec.height, spec.rate) == ("synthetic", 1920, 1080, 30)


def test_run_command_defaults_to_the_screen():
    args = cli.build_parser().parse_args(["run"])
    assert cli.synthetic_spec(args) is None


@pytest.mark.parametrize(
    "argv",
    [["test", "--seconds", "0"], ["test", "--width", "500"], ["test", "--synthetic-size", "big"], []],
)
def test_bad_arguments_are_refused(argv):
    with pytest.raises(SystemExit):
        cli.build_parser().parse_args(argv)
