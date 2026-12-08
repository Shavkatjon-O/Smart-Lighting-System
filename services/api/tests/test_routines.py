import time
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from app.modules.schedules.models import Schedule
from app.modules.schedules.services import due_key, next_run

TASHKENT = ZoneInfo("Asia/Tashkent")


def test_look_capture_and_apply(signed_in, fake, light):
    signed_in.post(f"/api/lights/{light['id']}/action", json={"action": {"kind": "color", "color": "#336699"}})
    look = signed_in.post("/api/looks/capture", json={"name": "Calm blue", "light_id": light["id"]}).json()
    assert look["action"]["kind"] == "color" and look["action"]["color"] == "#336699"
    signed_in.post(f"/api/lights/{light['id']}/action", json={"action": {"kind": "color", "color": "#000001"}})
    result = signed_in.post(f"/api/looks/{look['id']}/apply", json={"light_ids": []}).json()
    assert result["results"] == {str(light["id"]): "ok"}
    assert fake.commands("colorwc")[-1] == "#336699"


def test_look_cannot_nest(signed_in):
    response = signed_in.post("/api/looks", json={"name": "Loop", "action": {"kind": "look", "look_id": 1}})
    assert response.status_code == 422


def test_schedule_due_once_per_minute():
    schedule = Schedule(name="Wake", enabled=True, time="06:40", days=[0, 1, 2, 3, 4], light_ids=[], action={})
    monday = datetime(2026, 12, 7, 6, 40, 30, tzinfo=TASHKENT).astimezone(UTC)
    key = due_key(schedule, TASHKENT, monday)
    assert key == "2026-12-07T06:40"
    schedule.last_fired_key = key
    assert due_key(schedule, TASHKENT, monday) is None
    saturday = datetime(2026, 12, 12, 6, 40, 30, tzinfo=TASHKENT).astimezone(UTC)
    assert due_key(schedule, TASHKENT, saturday) is None


def test_next_run_skips_weekend():
    schedule = Schedule(name="Wake", enabled=True, time="06:40", days=[0, 1, 2, 3, 4], light_ids=[], action={})
    friday_evening = datetime(2026, 12, 11, 20, 0, tzinfo=TASHKENT).astimezone(UTC)
    assert next_run(schedule, TASHKENT, friday_evening).astimezone(TASHKENT).day == 14


def test_schedule_crud_and_run_now(signed_in, fake, light):
    body = {"name": "Night", "time": "23:30", "days": [6, 0, 0], "action": {"kind": "power", "on": False}}
    created = signed_in.post("/api/schedules", json=body).json()
    assert created["days"] == [0, 6] and created["next_run_at"]
    signed_in.post(f"/api/schedules/{created['id']}/run")
    assert fake.commands("turn")[-1] is False
    assert signed_in.patch(f"/api/schedules/{created['id']}", json={"enabled": False}).json()["next_run_at"] is None


def test_automation_hook_with_variants(signed_in, fake, light):
    body = {
        "name": "CI result",
        "action": {"kind": "flash", "color": "#ffffff", "times": 1, "period": 0.2},
        "variants": {
            "success": {"kind": "flash", "color": "#00ff00", "times": 1, "period": 0.2},
            "failure": {"kind": "color", "color": "#ff0000"},
        },
        "restore_after": 1,
    }
    automation = signed_in.post("/api/automations", json=body).json()
    assert automation["hook_url"].startswith("http://lights.example/api/hooks/")
    token = automation["hook_url"].rsplit("/", 1)[1]
    signed_in.cookies.clear()
    response = signed_in.post(f"/api/hooks/{token}?variant=failure")
    assert response.status_code == 202 and response.json()["variant"] == "failure"
    deadline = time.time() + 2
    while time.time() < deadline and "#ff0000" not in fake.commands("colorwc"):
        time.sleep(0.05)
    assert "#ff0000" in fake.commands("colorwc")
    assert signed_in.post(f"/api/hooks/{token}", json={"variant": "nope"}).status_code == 404
    assert signed_in.post("/api/hooks/not-a-token").status_code == 404


def test_rotating_the_hook_invalidates_the_old_url(signed_in, light):
    automation = signed_in.post(
        "/api/automations", json={"name": "Door", "action": {"kind": "power", "on": True}}
    ).json()
    old = automation["hook_url"].rsplit("/", 1)[1]
    rotated = signed_in.post(f"/api/automations/{automation['id']}/rotate").json()
    assert rotated["hook_url"].rsplit("/", 1)[1] != old
    assert signed_in.post(f"/api/hooks/{old}").status_code == 404
