from datetime import timedelta

from tests.conftest import next_tuesday_utc, setup_world


def _day(w, start, **extra):
    """Свободные начала за сутки вокруг start (спрашиваем от полуночи UTC)."""
    lo = start.replace(hour=0)
    params = {"from": lo.isoformat(), "to": (lo + timedelta(days=1)).isoformat(), "venue_id": w.venue["id"], **extra}
    params = {k: v for k, v in params.items() if v is not None}
    return w.athlete.get(f"/trainers/{w.trainer.me['id']}/slots", params=params)


def test_slots_follow_availability_and_bookings(env):
    w = setup_world(env)
    start = next_tuesday_utc(18)  # слоты тренера: вторник 17:00-21:00 по Берлину
    free = _day(w, start).json()
    assert len(free) == 4 and start.strftime("%Y-%m-%dT%H:00:00Z") in free
    assert len(_day(w, start, duration_min=120).json()) == 3
    assert _day(w, start + timedelta(days=1)).json() == []  # в среду тренер не работает

    body = {"trainer_id": w.trainer.me["id"], "venue_id": w.venue["id"], "sport": "tennis", "start_at": start.isoformat(), "duration_min": 60}
    rid = w.athlete.post("/requests", body).json()["id"]
    for who in (w.trainer, w.owner, w.athlete):
        assert who.post(f"/requests/{rid}/decision", {"decision": "agree"}).status_code == 200
    left = _day(w, start).json()
    assert len(left) == 3 and start.strftime("%Y-%m-%dT%H:00:00Z") not in left  # занятое время пропало


def test_slots_reject_long_range(env):
    w = setup_world(env)
    start = next_tuesday_utc(18)
    assert _day(w, start, to=(start + timedelta(days=5)).isoformat()).status_code == 422


def test_slots_without_venue_use_trainer_timezone(env):
    w = setup_world(env)  # расписание тренера: вторник 17:00-21:00, пояс по умолчанию Берлин
    start = next_tuesday_utc(18)
    assert _day(w, start, venue_id=None).json() == _day(w, start).json()
    body = {"sports": ["tennis"], "price_cents": 4000, "base_lat": 52.52, "base_lon": 13.40, "tz": "Europe/Moscow"}
    assert w.trainer.put("/trainer-profile", body).status_code == 200
    moscow = _day(w, start, venue_id=None).json()
    assert moscow[0].endswith("T14:00:00Z")  # 17:00 по Москве
    assert w.trainer.put("/trainer-profile", {**body, "tz": "Mars/Base"}).status_code == 422


def test_free_venue_with_owner_needs_no_approval(env):
    w = setup_world(env)
    free = w.owner.post("/venues", {"name": "Бесплатный зал", "type": "fitness_center", "lat": 52.52, "lon": 13.39, "price_cents": 0, "sports": ["tennis"]}).json()
    w.admin.post(f"/admin/moderation/venues/{free['id']}", {"action": "publish"})
    body = {"trainer_id": w.trainer.me["id"], "venue_id": free["id"], "sport": "tennis", "start_at": next_tuesday_utc(18).isoformat(), "duration_min": 60}
    r = w.athlete.post("/requests", body).json()
    assert [p["party"] for p in r["participations"]] == ["athlete", "trainer"]
    assert w.trainer.post(f"/requests/{r['id']}/decision", {"decision": "agree"}).json()["status"] == "venue_agreed"  # сразу к спортсмену
