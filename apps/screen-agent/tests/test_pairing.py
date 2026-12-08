import socket

import pytest

from screen_agent.pairing import PairingError, normalize_server, pair, session_cookie
from tests.fakeserver import PASSWORD, SESSION, TOKEN, FakeServer


@pytest.mark.parametrize(
    "given,expected",
    [
        ("http://192.168.1.10:8760", "http://192.168.1.10:8760"),
        ("http://192.168.1.10:8760/", "http://192.168.1.10:8760"),
        ("192.168.1.10:8760", "http://192.168.1.10:8760"),
        (" https://lights.example.com/home/ ", "https://lights.example.com/home"),
    ],
)
def test_normalize_server(given, expected):
    assert normalize_server(given) == expected


@pytest.mark.parametrize("given", ["ftp://192.168.1.10", "http://", "ws://192.168.1.10:8760"])
def test_normalize_server_rejects_other_schemes(given):
    with pytest.raises(PairingError):
        normalize_server(given)


def test_session_cookie_is_found_among_headers():
    headers = ["other=1; Path=/", "sls_session=abc.def; HttpOnly; Path=/; SameSite=lax"]
    assert session_cookie(headers) == "abc.def"


def test_session_cookie_missing_raises():
    with pytest.raises(PairingError):
        session_cookie(["other=1"])


def test_pair_signs_in_and_asks_for_a_ten_year_token():
    with FakeServer() as server:
        assert pair(server.url, PASSWORD) == TOKEN
        assert server.requests[0] == ("/api/auth/login", {"password": PASSWORD}, "")
        assert server.requests[1] == ("/api/auth/token", {"days": 3650}, f"sls_session={SESSION}")


def test_pair_with_a_wrong_password_fails():
    with FakeServer() as server:
        with pytest.raises(PairingError, match="refused the password"):
            pair(server.url, "wrong")


def test_pair_without_a_server_fails():
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    with pytest.raises(PairingError, match="cannot reach"):
        pair(f"http://127.0.0.1:{port}", PASSWORD)
