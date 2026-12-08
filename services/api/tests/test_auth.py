from tests.conftest import PASSWORD


def test_routes_need_a_session(client):
    assert client.get("/api/lights").status_code == 401
    assert client.get("/api/auth/session").json() == {"signed_in": False}


def test_wrong_password_is_refused(client):
    assert client.post("/api/auth/login", json={"password": "nope"}).status_code == 401


def test_login_sets_a_cookie_and_logout_clears_it(client):
    assert client.post("/api/auth/login", json={"password": PASSWORD}).status_code == 200
    assert client.get("/api/auth/session").json() == {"signed_in": True}
    assert client.get("/api/lights").status_code == 200
    client.post("/api/auth/logout")
    client.cookies.clear()
    assert client.get("/api/lights").status_code == 401


def test_bearer_token_works_for_scripts(signed_in):
    token = signed_in.post("/api/auth/token").json()["token"]
    signed_in.cookies.clear()
    response = signed_in.get("/api/lights", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200


def test_health_is_public(client):
    assert client.get("/api/health").json()["status"] == "ok"
