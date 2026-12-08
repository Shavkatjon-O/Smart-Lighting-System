import time

import jwt
import pytest
from starlette.websockets import WebSocketDisconnect

from app.modules.sync.imaging import encode_frame

RED = encode_frame(64, 27, bytes((220, 30, 30)) * (64 * 27))


def token(client, days=30):
    response = client.post("/api/auth/token", json={"days": days})
    assert response.status_code == 200
    return response.json()["token"]


def wait(client, check, socket=None, seconds=3.0):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if socket is not None:
            socket.send_bytes(RED)
        view = client.get("/api/sync").json()
        if check(view):
            return view
        time.sleep(0.05)
    raise AssertionError(client.get("/api/sync").json())


def source(client, name="PC screen"):
    headers = {"Authorization": f"Bearer {token(client)}"}
    return client.websocket_connect(f"/api/sync/source?name={name.replace(' ', '%20')}&kind=agent", headers=headers)


def test_long_lived_token(signed_in, settings):
    value = token(signed_in, days=3650)
    claims = jwt.decode(value, settings.secret_key, algorithms=["HS256"])
    assert claims["exp"] - claims["iat"] == 3650 * 86400


def test_source_needs_a_token(client):
    with client.websocket_connect("/api/sync/source?name=x") as socket:
        with pytest.raises(WebSocketDisconnect) as closed:
            socket.receive_text()
    assert closed.value.code == 4401


def test_malformed_frame_closes_the_source(signed_in):
    signed_in.post("/api/sync/start")
    with source(signed_in) as socket:
        assert socket.receive_json()["on"] is True
        socket.send_bytes(b"\x00\x01")
        with pytest.raises(WebSocketDisconnect) as closed:
            socket.receive_text()
    assert closed.value.code == 4400


def test_capture_follows_start_stop_and_the_newest_source(signed_in):
    with source(signed_in, "first") as first:
        assert first.receive_json() == {"type": "capture", "on": False}
        signed_in.post("/api/sync/start")
        assert first.receive_json() == {"type": "capture", "on": True, "width": 64, "fps": 25}
        with source(signed_in, "second") as second:
            assert second.receive_json()["on"] is True
            assert first.receive_json() == {"type": "capture", "on": False}
            view = signed_in.get("/api/sync").json()
            assert view["source"]["name"] == "second"
            assert [item["name"] for item in view["sources"]] == ["second", "first"]
        assert first.receive_json()["on"] is True
        signed_in.post("/api/sync/stop")
        assert first.receive_json() == {"type": "capture", "on": False}


def test_frames_drive_the_light_and_stop_restores_it(signed_in, fake, light):
    assert light["state"]["mode"] == "white"
    signed_in.post("/api/sync/start")
    with source(signed_in) as socket:
        socket.receive_json()
        socket.send_text('{"type": "hello", "screen": {"width": 3440, "height": 1440}}')
        view = wait(signed_in, lambda item: item["running"] and item["lights"] == [light["id"]], socket)
        assert view["source"]["screen"] == {"width": 3440, "height": 1440}
        assert view["source"]["width"] == 64 and view["source"]["height"] == 27
        state = signed_in.get(f"/api/lights/{light['id']}").json()["state"]
        assert state["mode"] == "sync" and state["sync"] == {"source": "PC screen"}
        assert True in fake.commands("realtime")
        assert fake.commands("brightness")[-1] == 100
        wait(signed_in, lambda item: len(fake.commands("frame")) > 3, socket)
        assert set(fake.commands("frame")) == {15}
        stopped = signed_in.post("/api/sync/stop").json()
    assert stopped["enabled"] is False and stopped["lights"] == []
    state = signed_in.get(f"/api/lights/{light['id']}").json()["state"]
    assert state["mode"] == "white" and state["kelvin"] == 2000
    assert fake.commands("realtime")[-1] is False


def test_lights_are_released_when_frames_stop(signed_in, fake, light, monkeypatch):
    monkeypatch.setattr("app.runtime.sync.IDLE", 0.3)
    signed_in.post("/api/sync/start")
    with source(signed_in) as socket:
        socket.receive_json()
        wait(signed_in, lambda item: item["running"], socket)
        view = wait(signed_in, lambda item: not item["running"])
        assert view["enabled"] is True
    assert signed_in.get(f"/api/lights/{light['id']}").json()["state"]["mode"] == "white"


def test_an_explicit_action_takes_the_light_out_of_sync(signed_in, fake, light):
    signed_in.post("/api/sync/start")
    with source(signed_in) as socket:
        socket.receive_json()
        wait(signed_in, lambda item: item["running"], socket)
        response = signed_in.post(
            f"/api/lights/{light['id']}/action", json={"action": {"kind": "color", "color": "#00ff00"}}
        )
        assert response.json()["state"]["mode"] == "color"
        view = wait(signed_in, lambda item: item["lights"] == [], socket)
        assert view["enabled"] is True
        for _ in range(5):
            socket.send_bytes(RED)
            time.sleep(0.05)
        assert signed_in.get("/api/sync").json()["lights"] == []
    assert signed_in.get(f"/api/lights/{light['id']}").json()["state"]["mode"] == "color"


def test_a_flash_plays_over_sync_and_sync_continues(signed_in, fake, light):
    signed_in.post("/api/sync/start")
    with source(signed_in) as socket:
        socket.receive_json()
        wait(signed_in, lambda item: item["running"], socket)
        flash = {"kind": "flash", "color": "#ffffff", "times": 1, "period": 0.2}
        response = signed_in.post(f"/api/lights/{light['id']}/action", json={"action": flash})
        assert response.json()["state"]["mode"] == "sync"
        assert signed_in.get("/api/sync").json()["lights"] == [light["id"]]
        signed_in.post("/api/sync/stop")


def test_settings_are_validated_and_kept(signed_in, light):
    bad = {"lights": [{"light_id": light["id"], "layout": "frame", "frame": {"left": 2, "top": 2, "right": 2}}]}
    assert signed_in.put("/api/sync/settings", json=bad).status_code == 422
    assert signed_in.put("/api/sync/settings", json={"lights": [{"light_id": 999}]}).status_code == 404
    twice = {"lights": [{"light_id": light["id"]}, {"light_id": light["id"]}]}
    assert signed_in.put("/api/sync/settings", json=twice).status_code == 422
    good = {
        "lights": [{"light_id": light["id"], "layout": "frame", "frame": {"left": 4, "top": 7, "right": 4}}],
        "smoothing": 300,
        "fps": 30,
    }
    saved = signed_in.put("/api/sync/settings", json=good).json()["settings"]
    assert saved["smoothing"] == 300 and saved["lights"][0]["frame"]["top"] == 7
    assert signed_in.get("/api/sync").json()["settings"] == saved


def test_discovery_during_sync_keeps_the_light_in_sync(signed_in, fake, light):
    signed_in.post("/api/sync/start")
    with source(signed_in) as socket:
        socket.receive_json()
        wait(signed_in, lambda item: item["running"], socket)
        signed_in.post("/api/lights/scan")
        for _ in range(5):
            socket.send_bytes(RED)
            time.sleep(0.05)
        assert signed_in.get(f"/api/lights/{light['id']}").json()["state"]["mode"] == "sync"
        assert signed_in.get("/api/sync").json()["lights"] == [light["id"]]
        signed_in.post("/api/sync/stop")
    assert signed_in.get(f"/api/lights/{light['id']}").json()["state"]["mode"] == "white"


def test_a_steady_stream_arms_real_time_mode_once(signed_in, fake, light, monkeypatch):
    monkeypatch.setattr("app.runtime.sync.REARM", 0.3)
    signed_in.post("/api/sync/start")
    with source(signed_in) as socket:
        socket.receive_json()
        wait(signed_in, lambda item: item["running"], socket)
        deadline = time.monotonic() + 1.5
        while time.monotonic() < deadline:
            socket.send_bytes(RED)
            time.sleep(0.05)
        assert fake.commands("realtime").count(True) == 1
        signed_in.post("/api/sync/stop")


def test_status_is_not_polled_while_streaming(signed_in, fake, light):
    signed_in.post("/api/sync/start")
    with source(signed_in) as socket:
        socket.receive_json()
        wait(signed_in, lambda item: item["running"], socket)
        before = len(fake.commands("devStatus"))
        assert signed_in.post(f"/api/lights/{light['id']}/refresh").status_code == 200
        assert len(fake.commands("devStatus")) == before
        signed_in.post("/api/sync/stop")
