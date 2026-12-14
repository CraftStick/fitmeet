from .conftest import Api, next_tuesday_utc, setup_world


def book(w, **kw):
    body = {"trainer_id": w.trainer.me["id"], "venue_id": w.venue["id"], "sport": "tennis", "start_at": next_tuesday_utc().isoformat(), **kw}
    return w.athlete.post("/requests", body)


def set_prefs(w, **prefs):
    base = {"sports": ["tennis"], "price_cents": 4000, "base_lat": 52.52, "base_lon": 13.40}
    r = w.trainer.put("/trainer-profile", {**base, **prefs})
    assert r.status_code == 200, r.text
    w.admin.post(f"/admin/moderation/trainers/{w.trainer.me['id']}", {"action": "publish"})  # правка профиля не снимает публикацию, но на всякий случай


def test_defaults_accept_everyone(env):
    w = setup_world(env)
    t = w.athlete.get(f"/trainers/{w.trainer.me['id']}").json()
    assert t["places"] == ["indoor", "outdoor"] and t["client_gender"] == "any" and t["levels"] == ["beginner", "intermediate", "advanced"]
    assert book(w).status_code == 201


def test_gender_preference_enforced(env):
    w = setup_world(env)
    set_prefs(w, client_gender="female")
    r = book(w)  # пол в профиле не указан
    assert r.status_code == 422 and r.json()["detail"]["code"] == "gender_required"
    w.athlete.c.patch("/api/v1/me", json={"gender": "male"}, headers=w.athlete.h)
    assert book(w).json()["detail"]["code"] == "gender_mismatch"
    w.athlete.c.patch("/api/v1/me", json={"gender": "female"}, headers=w.athlete.h)
    assert book(w).status_code == 201


def test_level_preference_enforced_and_overridable(env):
    w = setup_world(env)
    set_prefs(w, levels=["intermediate", "advanced"])
    assert book(w, level="beginner").json()["detail"]["code"] == "level_mismatch"
    assert book(w, level="advanced").status_code == 201
    w.athlete.c.patch("/api/v1/me", json={"level": "beginner"}, headers=w.athlete.h)  # уровень по умолчанию из профиля
    assert book(w).json()["detail"]["code"] == "level_mismatch"


def test_place_preference_enforced(env):
    w = setup_world(env)  # платный корт, не в зале
    set_prefs(w, places=["indoor"])
    r = book(w)
    assert r.status_code == 422 and r.json()["detail"]["code"] == "place_mismatch"
    set_prefs(w, places=["outdoor"])
    assert book(w).status_code == 201


def test_trainer_search_filters(env):
    w = setup_world(env)
    other = Api(env.client, "+491510000077", "Вторая")
    other.put("/trainer-profile", {"sports": ["tennis"], "price_cents": 3000, "base_lat": 52.52, "base_lon": 13.40, "places": ["indoor"], "client_gender": "female", "levels": ["beginner"]})
    w.admin.verify_trainer(other.me["id"])
    w.admin.post(f"/admin/moderation/trainers/{other.me['id']}", {"action": "publish"})
    names = lambda **p: sorted(t["name"] for t in w.athlete.get("/trainers", params=p).json())
    assert names() == ["Анна Мюллер", "Вторая"]
    assert names(place="outdoor") == ["Анна Мюллер"]
    assert names(place="indoor") == ["Анна Мюллер", "Вторая"]
    assert names(level="advanced") == ["Анна Мюллер"]
    assert names(level="beginner") == ["Анна Мюллер", "Вторая"]
    assert names(for_gender="male") == ["Анна Мюллер"]
    assert names(for_gender="female") == ["Анна Мюллер", "Вторая"]


def test_invalid_preferences_rejected(env):
    w = setup_world(env)
    base = {"sports": ["tennis"], "price_cents": 4000, "base_lat": 52.52, "base_lon": 13.40}
    assert w.trainer.put("/trainer-profile", {**base, "places": []}).status_code == 422
    assert w.trainer.put("/trainer-profile", {**base, "client_gender": "robots"}).status_code == 422
    assert w.athlete.c.patch("/api/v1/me", json={"gender": "x"}, headers=w.athlete.h).status_code == 422
