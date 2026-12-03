"""Демо-данные через публичное API (нужен OTP_DEV_MODE=1 и ADMIN_PHONES=+490000000001).

    python scripts/seed_demo.py http://localhost:8000
"""
import sys

import httpx

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
ONLY_SESSIONS = "--sessions" in sys.argv  # только демо-занятия, если остальное уже создано
BASE = (ARGS[0] if ARGS else "http://localhost:8000").rstrip("/") + "/api/v1"
c = httpx.Client(timeout=15)


def login(phone: str, name: str):
    code = c.post(f"{BASE}/auth/otp/request", json={"phone": phone}).json()["dev_code"]
    tok = c.post(f"{BASE}/auth/otp/verify", json={"phone": phone, "code": code}).json()
    h = {"Authorization": "Bearer " + tok["access_token"]}
    me = c.patch(f"{BASE}/me", json={"name": name}, headers=h).json()
    return h, me


def call(method, path, h, **kw):
    r = c.request(method, BASE + path, headers=h, **kw)
    if r.is_error:
        sys.exit(f"{method} {path} -> {r.status_code}: {r.text[:300]}")
    return r.json()


if not ONLY_SESSIONS:
    admin, _ = login("+490000000001", "Админ")
    # (телефон, имя, виды спорта, цена, lat, lon, о себе, где занимается, с кем, уровни)
    ALL = ["beginner", "intermediate", "advanced"]
    trainers = [
        ("+491510000011", "Анна Мюллер", ["tennis", "padel"], 4500, 52.52, 13.40, "Тренер по теннису, 8 лет опыта.", ["indoor", "outdoor"], "any", ALL),
        ("+491510000012", "Marco Rossi", ["running", "fitness"], 3000, 52.50, 13.35, "Беговые и функциональные тренировки в парке.", ["outdoor"], "any", ["intermediate", "advanced"]),
        ("+491510000013", "Лена Краузе", ["yoga", "fitness"], 3500, 52.54, 13.42, "Йога с нуля, только для женщин, в зале.", ["indoor"], "female", ["beginner", "intermediate"]),
    ]
    for phone, name, sports, price, lat, lon, bio, places, cgender, levels in trainers:
        h, me = login(phone, name)
        call("PUT", "/trainer-profile", h, json={"bio": bio, "experience_months": 96 if name == "Анна Мюллер" else 72, "price_cents": price, "radius_km": 10, "sports": sports, "base_lat": lat, "base_lon": lon, "places": places, "client_gender": cgender, "levels": levels})
        call("PUT", "/availability", h, params={"owner_type": "trainer", "owner_id": me["id"]}, json=[{"weekday": d, "start_min": 8 * 60, "end_min": 22 * 60} for d in range(7)])
        call("POST", f"/admin/moderation/trainers/{me['id']}", admin, json={"action": "publish"})
        if name == "Анна Мюллер":
            call("POST", "/admin/visits", admin, json={"target_type": "trainer", "target_id": me["id"], "courier_partner": "Kurier Berlin GmbH"})
            visit = call("GET", "/admin/visits", admin)[-1]
            call("POST", f"/admin/visits/{visit['id']}/result", admin, json={"result": "done"})

    owner, _ = login("+491510000021", "Tennis Club Mitte")
    venues = [(owner, {"name": "Tennis Club Mitte", "type": "paid", "address": "Invalidenstr. 10, Berlin", "lat": 52.53, "lon": 13.38, "price_cents": 1800, "hours": "07:00–23:00", "tz": "Europe/Berlin", "sports": ["tennis", "padel"]}),
              (owner, {"name": "Fit Studio Berlin", "type": "fitness_center", "address": "Torstr. 55, Berlin", "lat": 52.529, "lon": 13.402, "price_cents": 1200, "hours": "06:00–23:00", "tz": "Europe/Berlin", "sports": ["fitness", "yoga", "boxing"]}),
              (owner, {"name": "Tiergarten, Spielwiese", "type": "free_outdoor", "address": "Tiergarten, Berlin", "lat": 52.514, "lon": 13.35, "price_cents": 0, "sports": ["running", "yoga", "fitness"]})]
    for who, body in venues:
        v = call("POST", "/venues", who, json=body)
        if body["type"] != "free_outdoor":
            call("PUT", "/availability", who, params={"owner_type": "venue", "owner_id": v["id"]}, json=[{"weekday": d, "start_min": 7 * 60, "end_min": 23 * 60} for d in range(7)])
        call("POST", f"/admin/moderation/venues/{v['id']}", admin, json={"action": "publish"})


def seed_sessions():
    """Демо-спортсмен с подтверждёнными занятиями, чтобы календарь расписания не был пустым."""
    from datetime import datetime, timedelta, timezone
    from zoneinfo import ZoneInfo

    ath, _ = login("+491510000010", "Демо Спортсмен")
    owner, _ = login("+491510000021", "Tennis Club Mitte")
    trainers = {t["name"]: t for t in call("GET", "/trainers", ath, params={"lat": 52.52, "lon": 13.405, "radius_km": 50})}
    venues = {v["name"]: v for v in call("GET", "/venues", ath, params={"lat": 52.52, "lon": 13.405, "radius_km": 50, "limit": 300})}
    berlin = ZoneInfo("Europe/Berlin")

    def when(days: int, hour: int) -> str:
        d = (datetime.now(berlin) + timedelta(days=days)).replace(hour=hour, minute=0, second=0, microsecond=0)
        return d.astimezone(timezone.utc).isoformat()

    plan = [  # (тренер, площадка, вид спорта, через сколько дней, час, минут, недель)
        ("Анна Мюллер", "Tennis Club Mitte", "tennis", 2, 18, 60, 1),
        ("Анна Мюллер", "Tennis Club Mitte", "padel", 4, 10, 90, 4),
        ("Marco Rossi", "Tiergarten, Spielwiese", "running", 6, 9, 60, 1),
    ]
    logged: dict = {}
    for trainer, venue, sport, days, hour, dur, weeks in plan:
        tid, vid = trainers[trainer]["id"], venues[venue]["id"]
        tr = {"+491510000011": "Анна Мюллер", "+491510000012": "Marco Rossi"}
        phone = next(p for p, n in tr.items() if n == trainer)
        if phone not in logged:
            logged[phone], _ = login(phone, trainer)
        th = logged[phone]
        r = c.post(BASE + "/requests", headers=ath, json={"trainer_id": tid, "venue_id": vid, "sport": sport, "start_at": when(days, hour), "duration_min": dur, "weeks": weeks, "level": "intermediate"})
        if r.status_code == 409:  # это занятие уже создавали раньше
            continue
        if r.is_error:
            sys.exit(f"POST /requests -> {r.status_code}: {r.text[:300]}")
        req = r.json()
        call("POST", f"/requests/{req['id']}/decision", th, json={"decision": "agree"})
        if venues[venue]["type"] != "free_outdoor":  # бесплатной уличной площадке согласие владельца не нужно
            call("POST", f"/requests/{req['id']}/decision", owner, json={"decision": "agree"})
        call("POST", f"/requests/{req['id']}/decision", ath, json={"decision": "agree"})
    print("OK: demo sessions created for athlete +491510000010.")


seed_sessions()
if not ONLY_SESSIONS:
    print("OK: demo data created. Admin +490000000001, athlete: any new number, demo athlete +491510000010 (with sessions).")
