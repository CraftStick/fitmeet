from app.config import settings
from app.demo import demo_price_cents

from .test_osm import patch_overpass
from .conftest import Api


def test_demo_prices_are_stable_and_in_range():
    a = demo_price_cents("node/1", "paid", ["tennis"])
    assert a == demo_price_cents("node/1", "paid", ["tennis"]) and 1800 <= a <= 3500 and a % 50 == 0
    assert 500 <= demo_price_cents("node/2", "paid", ["swimming"]) <= 1200


def test_demo_mode_makes_imported_venues_bookable_with_prices(env, monkeypatch):
    monkeypatch.setattr(settings, "demo_mode", True)
    patch_overpass(monkeypatch)
    u = Api(env.client, "+491510000010", "Гость")
    u.post("/venues/osm/sync?lat=52.52&lon=13.40&radius_km=10")
    venues = {v["name"]: v for v in u.get("/venues", params={"lat": 52.52, "lon": 13.4, "radius_km": 20}).json()}
    for name in ("McFit Mitte", "Tenniscenter", "Paid padel"):
        v = venues[name]
        assert v["has_owner"] and v["price_known"] and v["price_cents"] > 0, name
    cfg = u.get("/config").json()
    assert cfg["demo"] is True and cfg["rates"]["EUR"] == 1.0 and cfg["rates"]["RUB"] > 1
    owner = Api(env.client, settings.demo_owner_phone, "x")
    assert "venue" in owner.get("/me").json()["roles"]


def test_without_demo_mode_nothing_is_faked(env, monkeypatch):
    monkeypatch.setattr(settings, "demo_mode", False)
    patch_overpass(monkeypatch)
    u = Api(env.client, "+491510000010", "Гость")
    u.post("/venues/osm/sync?lat=52.52&lon=13.40&radius_km=10")
    gym = next(v for v in u.get("/venues", params={"lat": 52.52, "lon": 13.4, "radius_km": 20}).json() if v["name"] == "McFit Mitte")
    assert not gym["has_owner"] and not gym["price_known"]
    assert u.get("/config").json()["demo"] is False


def test_demo_upgrade_also_fixes_already_imported_venues(env, monkeypatch):
    patch_overpass(monkeypatch)
    u = Api(env.client, "+491510000010", "Гость")
    u.post("/venues/osm/sync?lat=52.52&lon=13.40&radius_km=10")  # импорт без демо
    monkeypatch.setattr(settings, "demo_mode", True)
    u.post("/venues/osm/sync?lat=52.52&lon=13.40&radius_km=10")  # квадрат уже загружен, но демо-обновление применяется
    gym = next(v for v in u.get("/venues", params={"lat": 52.52, "lon": 13.4, "radius_km": 20}).json() if v["name"] == "McFit Mitte")
    assert gym["has_owner"] and gym["price_known"]

def test_demo_login_rejects_unlisted_numbers_and_existing_sessions(env, monkeypatch):
    from app.security import make_token

    phone = "+491510000050"
    user = Api(env.client, phone, "Гость")
    url = "/api/v1/auth/"
    code = env.client.post(url + "otp/request", json={"phone": phone}).json()["dev_code"]
    refresh = make_token(user.me["id"], "refresh")
    monkeypatch.setattr(settings, "demo_mode", True)
    assert env.client.post(url + "otp/request", json={"phone": phone}).status_code == 403
    assert env.client.post(url + "otp/verify", json={"phone": phone, "code": code}).status_code == 403
    assert env.client.post(url + "refresh", json={"refresh_token": refresh}).status_code == 403
    assert user.get("/me").status_code == 403
