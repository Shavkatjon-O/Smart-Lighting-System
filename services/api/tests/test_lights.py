import time
from dataclasses import replace


def act(client, light_id, action):
    response = client.post(f"/api/lights/{light_id}/action", json={"action": action})
    assert response.status_code == 200, response.text
    return response.json()


def test_scan_registers_the_light_once(signed_in, fake):
    first = signed_in.post("/api/lights/scan").json()
    second = signed_in.post("/api/lights/scan").json()
    assert first["added"] == 1 and second["added"] == 0
    light = second["lights"][0]
    assert light["model"] == "H619A"
    assert light["name"] == "RGBIC Pro Strip Lights"
    assert light["segments"] == 15
    assert light["capabilities"]["realtime"] is True
    assert light["online"] is True
    assert light["state"]["mode"] == "white" and light["state"]["kelvin"] == 2000


def test_address_follows_the_device_id(signed_in, fake, light):
    fake.lights = [replace(fake.lights[0], address="192.168.1.77")]
    lights = signed_in.post("/api/lights/scan").json()["lights"]
    assert len(lights) == 1 and lights[0]["address"] == "192.168.1.77"


def test_color_white_brightness_and_power(signed_in, fake, light):
    state = act(signed_in, light["id"], {"kind": "color", "color": "#FF0000", "brightness": 80})["state"]
    assert state["mode"] == "color" and state["color"] == "#ff0000" and state["brightness"] == 80
    assert fake.commands("colorwc")[-1] == "#ff0000"
    state = act(signed_in, light["id"], {"kind": "white", "kelvin": 4000})["state"]
    assert state["mode"] == "white" and state["kelvin"] == 4000
    act(signed_in, light["id"], {"kind": "power", "on": False})
    assert fake.commands("turn")[-1] is False


def test_segments_send_one_packet_per_color(signed_in, fake, light):
    colors = ["#ff0000"] * 5 + ["#00ff00"] * 5 + ["#0000ff"] * 5
    state = act(signed_in, light["id"], {"kind": "segments", "colors": colors})["state"]
    assert state["mode"] == "segments" and len(state["segments"]) == 15
    assert len(fake.commands("ptReal")[-1]) == 3


def test_segments_are_resampled_to_the_strip(signed_in, fake, light):
    state = act(signed_in, light["id"], {"kind": "segments", "colors": ["#ff0000", "#0000ff"]})["state"]
    assert len(state["segments"]) == 15


def test_effect_streams_frames_until_replaced(signed_in, fake, light):
    state = act(signed_in, light["id"], {"kind": "effect", "effect": "rainbow", "params": {"speed": 5}})["state"]
    assert state["mode"] == "effect" and state["effect"]["params"]["speed"] == 5
    time.sleep(0.4)
    assert len(fake.commands("frame")) > 2
    assert fake.commands("realtime")[0] is True
    act(signed_in, light["id"], {"kind": "color", "color": "#00ff00"})
    assert fake.commands("realtime")[-1] is False
    frames = len(fake.commands("frame"))
    time.sleep(0.2)
    assert len(fake.commands("frame")) == frames


def test_unknown_effect_is_404(signed_in, light):
    response = signed_in.post(f"/api/lights/{light['id']}/action", json={"action": {"kind": "effect", "effect": "x"}})
    assert response.status_code == 404


def test_scene_sends_parameter_frames_then_code(signed_in, fake, light):
    state = act(signed_in, light["id"], {"kind": "scene", "code": 8, "name": "Twinkle"})["state"]
    assert state["mode"] == "scene" and state["scene"]["code"] == 8
    assert fake.commands("ptReal")[-1] == ["MwUECAAAAAAAAAAAAAAAAAAAADo="]
    act(signed_in, light["id"], {"kind": "scene", "code": 212, "name": "Forest", "parameter": "AQID"})
    frames = fake.commands("ptReal")[-1]
    assert len(frames) == 2 and frames[0].startswith("o/8BAQI")


def test_music_mode(signed_in, fake, light):
    state = act(signed_in, light["id"], {"kind": "music", "mode": 5, "sensitivity": 50})["state"]
    assert state["mode"] == "music" and state["music"] == {"mode": 5, "sensitivity": 50}
    assert fake.commands("ptReal")[-1] == ["MwUTBTIAAAAAAAAAAAAAAAAAABI="]
    modes = signed_in.get("/api/effects/music").json()
    assert modes[0] == {"code": 5, "name": "Energic"}


def test_flash_restores_the_previous_color(signed_in, fake, light):
    act(signed_in, light["id"], {"kind": "color", "color": "#123456"})
    state = act(signed_in, light["id"], {"kind": "flash", "color": "#ff0000", "times": 2, "period": 0.2})["state"]
    assert state["mode"] == "color" and state["color"] == "#123456"
    assert fake.commands("colorwc")[-1] == "#123456"


def test_group_action_targets_every_visible_light(signed_in, fake, light):
    response = signed_in.post("/api/actions", json={"light_ids": [], "action": {"kind": "power", "on": True}})
    assert response.json()["results"] == {str(light["id"]): "ok"}


def test_update_and_delete(signed_in, light):
    response = signed_in.patch(f"/api/lights/{light['id']}", json={"name": "Desk", "room": "Office", "segments": 10})
    assert response.json()["name"] == "Desk" and response.json()["segments"] == 10
    assert signed_in.delete(f"/api/lights/{light['id']}").status_code == 204
    assert signed_in.get(f"/api/lights/{light['id']}").status_code == 404


def test_offline_light_is_reported(signed_in, fake, light):
    fake.status_reply = None
    assert signed_in.post(f"/api/lights/{light['id']}/refresh").json()["online"] is False


def test_effect_catalog(signed_in):
    effects = {effect["name"]: effect for effect in signed_in.get("/api/effects").json()}
    assert {"rainbow", "sunrise", "focus", "candle", "police"} <= set(effects)
    assert effects["focus"]["finite"] is True and effects["focus"]["finish"] == "restore"


def test_stop_returns_to_the_look_before_the_effect(signed_in, fake, light):
    act(signed_in, light["id"], {"kind": "color", "color": "#224466"})
    act(signed_in, light["id"], {"kind": "effect", "effect": "rainbow"})
    act(signed_in, light["id"], {"kind": "effect", "effect": "candle"})
    state = signed_in.post(f"/api/lights/{light['id']}/stop").json()["state"]
    assert state["mode"] == "color" and state["color"] == "#224466"
    assert fake.commands("realtime")[-1] is False


def test_an_effect_arms_real_time_mode_once(signed_in, fake, light):
    act(signed_in, light["id"], {"kind": "effect", "effect": "rainbow"})
    time.sleep(0.6)
    assert fake.commands("realtime").count(True) == 1
    assert len(fake.commands("frame")) > 3
    signed_in.post(f"/api/lights/{light['id']}/stop")
