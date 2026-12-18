import pytest

from app import osm

from .conftest import Api, next_tuesday_utc, setup_world

ELEMENTS = [
    {"type": "node", "id": 1, "lat": 52.52, "lon": 13.40, "tags": {"leisure": "fitness_centre", "name": "McFit Mitte", "addr:street": "Torstr.", "addr:housenumber": "1", "addr:city": "Berlin", "opening_hours": "24/7"}},
    {"type": "way", "id": 2, "center": {"lat": 52.53, "lon": 13.41}, "tags": {"leisure": "sports_centre", "name": "Tenniscenter", "sport": "tennis", "indoor": "yes"}},
    {"type": "way", "id": 3, "center": {"lat": 52.51, "lon": 13.35}, "tags": {"leisure": "pitch", "name": "Bolzplatz", "sport": "soccer"}},
    {"type": "way", "id": 4, "center": {"lat": 52.50, "lon": 13.30}, "tags": {"leisure": "pitch", "name": "Private court", "sport": "tennis", "access": "private"}},
    {"type": "way", "id": 5, "center": {"lat": 52.50, "lon": 13.31}, "tags": {"leisure": "pitch", "sport": "tennis"}},  # без названия
    {"type": "node", "id": 6, "lat": 52.49, "lon": 13.32, "tags": {"leisure": "pitch", "name": "Paid padel", "sport": "padel", "fee": "yes"}},
]



class _FakeResponse:
    def __init__(self, body):
        self.body = body

    def raise_for_status(self):
        pass

    def json(self):
        if isinstance(self.body, Exception):
            raise self.body
        return self.body


def test_fetch_overpass_retries_bad_response(monkeypatch):
    monkeypatch.setattr(osm.settings, "overpass_url", "https://mirror.test")
    monkeypatch.setattr(osm, "PUBLIC_ENDPOINTS", ())
    calls = []

    def fake_post(url, **kwargs):
        calls.append(url)
        if len(calls) == 1:
            return _FakeResponse(ValueError("not json"))
        return _FakeResponse({"elements": ELEMENTS[:1]})

    monkeypatch.setattr(osm.httpx, "post", fake_post)
    assert osm.fetch_overpass([(0, 0, 1, 1)]) == ELEMENTS[:1]
    assert len(calls) == 2


def test_fetch_overpass_rejects_error_remark_without_hammering(monkeypatch):
    monkeypatch.setattr(osm.settings, "overpass_url", "https://mirror.test")
    monkeypatch.setattr(osm, "PUBLIC_ENDPOINTS", ())
    calls = []

    def fake_post(url, **kwargs):
        calls.append(kwargs["data"]["data"])
        return _FakeResponse({"elements": [], "remark": "runtime error: Query timed out"})

    monkeypatch.setattr(osm.httpx, "post", fake_post)
    with pytest.raises(osm.OsmError):
        osm.fetch_overpass([(0, 0, 1, 1)])
    assert len(calls) == 1


def test_fetch_overpass_loads_tiles_separately(monkeypatch):
    monkeypatch.setattr(osm.settings, "overpass_url", "https://mirror.test")
    monkeypatch.setattr(osm, "PUBLIC_ENDPOINTS", ())
    calls = []

    def fake_post(url, **kwargs):
        query = kwargs["data"]["data"]
        calls.append(query)
        return _FakeResponse({"elements": [{"type": "node", "id": 1 if "(0.00000,0.00000" in query else 2}]})

    monkeypatch.setattr(osm.httpx, "post", fake_post)
    result = osm.fetch_overpass([(0, 0, 1, 1), (1, 1, 2, 2)])
    assert sorted(e["id"] for e in result) == [1, 2]
    assert len(calls) == 2

def patch_overpass(monkeypatch, elements=ELEMENTS):
    calls = []
    monkeypatch.setattr(osm, "fetch_overpass", lambda boxes: calls.append(boxes) or elements)
    return calls


def test_element_mapping():
    gym, hall, pitch, private, unnamed, padel = (osm.element_to_venue(e) for e in ELEMENTS)
    assert gym["type"] == "fitness_center" and gym["indoor"] and not gym["price_known"] and gym["address"] == "Torstr. 1, Berlin" and gym["tz"] == "Europe/Berlin"
    assert hall["type"] == "paid" and hall["indoor"] and hall["sports"] == ["tennis"]
    assert pitch["type"] == "free_outdoor" and pitch["price_known"] and pitch["sports"] == ["football"]
    assert private is None and unnamed is None  # закрытые и безымянные пропускаем
    assert padel["type"] == "paid" and not padel["price_known"]


def test_guess_tz_for_cis():
    from app.geo import guess_tz

    assert guess_tz(55.67, 37.65) == "Europe/Moscow"
    assert guess_tz(43.25, 76.9) == "Asia/Almaty"


def test_sync_imports_once_and_lists(env, monkeypatch):
    calls = patch_overpass(monkeypatch)
    u = Api(env.client, "+491510000050", "Гость")
    r = u.post("/venues/osm/sync?lat=52.52&lon=13.40&radius_km=10").json()
    assert r["imported"] == 4 and len(calls) == 1
    assert u.post("/venues/osm/sync?lat=52.52&lon=13.40&radius_km=10").json() == {"imported": 0, "tiles": 0}  # квадрат уже загружен
    assert len(calls) == 1
    names = {v["name"]: v for v in u.get("/venues", params={"lat": 52.52, "lon": 13.4, "radius_km": 20}).json()}
    assert set(names) == {"McFit Mitte", "Tenniscenter", "Bolzplatz", "Paid padel"}
    assert names["McFit Mitte"]["source"] == "osm" and names["McFit Mitte"]["has_owner"] is False


def test_free_and_paid_filters_with_unknown_prices(env, monkeypatch):
    patch_overpass(monkeypatch)
    u = Api(env.client, "+491510000050", "Гость")
    u.post("/venues/osm/sync?lat=52.52&lon=13.40&radius_km=10")
    q = lambda free: sorted(v["name"] for v in u.get("/venues", params={"lat": 52.52, "lon": 13.4, "radius_km": 20, "free": free}).json())
    assert q("true") == ["Bolzplatz"]
    assert q("false") == ["McFit Mitte", "Paid padel", "Tenniscenter"]  # цена не указана = не бесплатно


def test_sync_requires_login_and_reports_overpass_failure(env, monkeypatch):
    assert env.client.post("/api/v1/venues/osm/sync?lat=1&lon=1").status_code == 401

    def boom(boxes):
        raise osm.OsmError("down")

    monkeypatch.setattr(osm, "fetch_overpass", boom)
    u = Api(env.client, "+491510000050", "Гость")
    assert u.post("/venues/osm/sync?lat=52.52&lon=13.40").status_code == 503


def test_cannot_book_unclaimed_paid_venue_but_can_book_free_pitch(env, monkeypatch):
    patch_overpass(monkeypatch)
    w = setup_world(env)
    w.athlete.post("/venues/osm/sync?lat=52.52&lon=13.40&radius_km=10")
    by_name = {v["name"]: v for v in w.athlete.get("/venues", params={"lat": 52.52, "lon": 13.4, "radius_km": 20}).json()}
    body = lambda v: {"trainer_id": w.trainer.me["id"], "venue_id": v["id"], "sport": "tennis", "start_at": next_tuesday_utc().isoformat()}
    r = w.athlete.post("/requests", body(by_name["Tenniscenter"]))
    assert r.status_code == 422 and r.json()["detail"]["code"] == "venue_unclaimed"
    # уличная бесплатная площадка бронируется без владельца (тренер ведёт теннис, площадка — футбол, но проверка вида спорта у площадки не требуется)
    ok = w.athlete.post("/requests", body(by_name["Bolzplatz"]))
    assert ok.status_code == 201 and {p["party"] for p in ok.json()["participations"]} == {"athlete", "trainer"}


def test_claim_flow(env, monkeypatch):
    patch_overpass(monkeypatch)
    w = setup_world(env)
    w.athlete.post("/venues/osm/sync?lat=52.52&lon=13.40&radius_km=10")
    gym = next(v for v in w.athlete.get("/venues", params={"lat": 52.52, "lon": 13.4, "radius_km": 20}).json() if v["name"] == "McFit Mitte")
    pitch = next(v for v in w.athlete.get("/venues", params={"lat": 52.52, "lon": 13.4, "radius_km": 20}).json() if v["name"] == "Bolzplatz")
    assert w.owner.post(f"/venues/{pitch['id']}/claim", {}).status_code == 409  # уличные площадки без владельца
    assert w.owner.get(f"/venues/{gym['id']}/claim").json()["status"] is None
    assert w.owner.post(f"/venues/{gym['id']}/claim", {"note": "Я управляющий"}).status_code == 201
    assert w.owner.post(f"/venues/{gym['id']}/claim", {}).status_code == 409  # повторно нельзя
    assert w.athlete.post(f"/venues/{gym['id']}/claim", {}).status_code == 201
    queue = w.admin.get("/admin/queue/claims").json()
    assert len(queue) == 2 and queue[0]["venue_name"] == "McFit Mitte" and queue[0]["note"] == "Я управляющий"
    assert w.admin.post(f"/admin/moderation/claims/{queue[0]['id']}", {"action": "reject"}).status_code == 422  # нужна причина
    assert w.admin.post(f"/admin/moderation/claims/{queue[0]['id']}", {"action": "publish"}).status_code == 200
    # победитель стал владельцем, конкурирующая заявка отклонена автоматически
    assert "venue" in w.owner.get("/me").json()["roles"]
    assert w.athlete.get(f"/venues/{gym['id']}/claim").json()["status"] == "rejected"
    assert w.admin.get("/admin/queue/claims").json() == []
    types = {n["type"] for n in w.owner.get("/notifications").json()}
    assert "claim_approved" in types
    # теперь владелец правит площадку и указывает цену, а заявки на неё идут через его согласие
    upd = w.owner.c.patch(f"/api/v1/venues/{gym['id']}", json={"name": "McFit Mitte", "type": "fitness_center", "address": "Torstr. 1", "lat": 52.52, "lon": 13.4, "price_cents": 900, "sports": ["tennis"]}, headers=w.owner.h).json()
    assert upd["price_known"] is True and upd["has_owner"] is True
    assert upd["moderation_status"] == "pending"
    assert w.admin.post(f"/admin/moderation/venues/{gym['id']}", {"action": "publish"}).status_code == 200
    w.owner.put("/availability", [{"weekday": 1, "start_min": 8 * 60, "end_min": 22 * 60}], params={"owner_type": "venue", "owner_id": gym["id"]})
    req = w.athlete.post("/requests", {"trainer_id": w.trainer.me["id"], "venue_id": gym["id"], "sport": "tennis", "start_at": next_tuesday_utc().isoformat()})
    assert req.status_code == 201 and "venue" in {p["party"] for p in req.json()["participations"]}


def test_refetch_after_30_days_keeps_claimed_venues(env, monkeypatch):
    from datetime import timedelta

    from app.models import OsmTile, Venue

    calls = patch_overpass(monkeypatch)
    u = Api(env.client, "+491510000050", "Гость")
    u.post("/venues/osm/sync?lat=52.52&lon=13.40&radius_km=10")
    with env.Session() as db:
        for t in db.query(OsmTile):
            t.fetched_at -= timedelta(days=31)
        gym = db.query(Venue).filter(Venue.name == "McFit Mitte").one()
        gym.owner_id, gym.name = 1, "Переименован владельцем"
        db.commit()
    again = u.post("/venues/osm/sync?lat=52.52&lon=13.40&radius_km=10").json()
    assert len(calls) == 2 and again["imported"] == 0  # новых нет, дубликатов нет
    with env.Session() as db:
        assert db.query(Venue).filter(Venue.osm_id == "node/1").one().name == "Переименован владельцем"


def test_many_tiles_are_capped_and_nearest_first(env, monkeypatch):
    calls = patch_overpass(monkeypatch, [])
    u = Api(env.client, "+491510000050", "Гость")
    u.post("/venues/osm/sync?lat=52.52&lon=13.40&radius_km=15")
    assert len(calls) == 1 and len(calls[0]) <= osm.MAX_TILES_PER_CALL
    first = calls[0][0]  # самый близкий квадрат содержит точку пользователя
    assert first[0] <= 52.52 <= first[2] and first[1] <= 13.40 <= first[3]


def test_confirmed_venues_sort_before_unclaimed_osm(env, monkeypatch):
    patch_overpass(monkeypatch)
    w = setup_world(env)  # Tennis Club Mitte с владельцем в 52.53, 13.38
    w.athlete.post("/venues/osm/sync?lat=52.52&lon=13.40&radius_km=10")
    names = [v["name"] for v in w.athlete.get("/venues", params={"lat": 52.52, "lon": 13.4, "radius_km": 20}).json()]
    assert names.index("Tennis Club Mitte") < names.index("McFit Mitte") and names.index("Bolzplatz") < names.index("McFit Mitte")
