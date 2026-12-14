"""Демо-данные через публичное API (нужен OTP_DEV_MODE=1 и ADMIN_PHONES=+490000000001).

    python scripts/seed_demo.py http://localhost:8000

После API-сида можно добавить историю (прошедшие занятия, отзывы, выплаты) скриптом
scripts/seed_history.py — он пишет прямо в ту же базу.
"""
import sys

import httpx

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
ONLY_SESSIONS = "--sessions" in sys.argv  # только демо-занятия, если остальное уже создано
BASE = (ARGS[0] if ARGS else "http://localhost:8000").rstrip("/") + "/api/v1"
c = httpx.Client(timeout=20)
ALL = ["beginner", "intermediate", "advanced"]
_SESS: dict[str, tuple[dict, dict]] = {}  # один вход на телефон за запуск: OTP ограничен 5 запросами в час


def login(phone: str, name: str):
    if phone in _SESS:
        return _SESS[phone]
    code = c.post(f"{BASE}/auth/otp/request", json={"phone": phone}).json()["dev_code"]
    tok = c.post(f"{BASE}/auth/otp/verify", json={"phone": phone, "code": code}).json()
    h = {"Authorization": "Bearer " + tok["access_token"]}
    me = c.patch(f"{BASE}/me", json={"name": name}, headers=h).json()
    _SESS[phone] = (h, me)
    return h, me


def call(method, path, h, **kw):
    r = c.request(method, BASE + path, headers=h, **kw)
    if r.is_error:
        sys.exit(f"{method} {path} -> {r.status_code}: {r.text[:300]}")
    return r.json()


def safe(method, path, h, ok=(200, 201, 409), **kw):
    r = c.request(method, BASE + path, headers=h, **kw)
    if r.status_code not in ok and r.is_error:
        sys.exit(f"{method} {path} -> {r.status_code}: {r.text[:300]}")
    return r


# (телефон, имя, виды спорта, цена, lat, lon, о себе, где занимается, с кем, уровни)
TRAINERS = [
    ("+491510000011", "Анна Мюллер", ["tennis", "padel"], 4500, 52.520, 13.400, "Тренер по теннису и паделу, 8 лет опыта.", ["indoor", "outdoor"], "any", ALL),
    ("+491510000012", "Marco Rossi", ["running", "fitness"], 3000, 52.500, 13.350, "Беговые и функциональные тренировки в парке.", ["outdoor"], "any", ["intermediate", "advanced"]),
    ("+491510000013", "Лена Краузе", ["yoga", "fitness"], 3500, 52.540, 13.420, "Йога с нуля, только для женщин, в зале.", ["indoor"], "female", ["beginner", "intermediate"]),
    ("+491510000111", "Сара Нойман", ["yoga", "fitness"], 3800, 52.505, 13.390, "Мягкая йога и растяжка для любого уровня.", ["indoor"], "any", ALL),
    ("+491510000112", "Давид Кляйн", ["fitness", "boxing"], 4200, 52.495, 13.430, "Функционалка и бокс: техника, сила, выносливость.", ["indoor"], "any", ["intermediate", "advanced"]),
    ("+491510000113", "Олег Петров", ["swimming", "tennis"], 4000, 52.515, 13.410, "Плавание для взрослых и техника тенниса.", ["indoor"], "any", ALL),
]
PENDING_TRAINER = ("+491510000114", "Ника Соловьёва", ["tennis"], 5000, 52.525, 13.415, "Начинающий тренер, ждёт проверки.", ["outdoor"], "any", ALL)

# (телефон владельца, {площадка}, публиковать)
VENUES = [
    ("+491510000021", {"name": "Tennis Club Mitte", "type": "paid", "address": "Invalidenstr. 10, Berlin", "lat": 52.530, "lon": 13.380, "price_cents": 1800, "hours": "07:00–23:00", "tz": "Europe/Berlin", "sports": ["tennis", "padel"]}, True),
    ("+491510000021", {"name": "Fit Studio Berlin", "type": "fitness_center", "address": "Torstr. 55, Berlin", "lat": 52.529, "lon": 13.402, "price_cents": 1200, "hours": "06:00–23:00", "tz": "Europe/Berlin", "sports": ["fitness", "yoga", "boxing"]}, True),
    ("+491510000021", {"name": "Tiergarten, Spielwiese", "type": "free_outdoor", "address": "Tiergarten, Berlin", "lat": 52.514, "lon": 13.350, "price_cents": 0, "sports": ["running", "yoga", "fitness"]}, True),
    ("+491510000021", {"name": "Schwimmhalle Mitte", "type": "paid", "address": "Seydelstr. 7, Berlin", "lat": 52.507, "lon": 13.395, "price_cents": 1500, "indoor": True, "hours": "06:00–22:00", "tz": "Europe/Berlin", "sports": ["swimming"]}, True),
    ("+491510000021", {"name": "Boxring Kreuzberg", "type": "fitness_center", "address": "Oranienstr. 20, Berlin", "lat": 52.500, "lon": 13.420, "price_cents": 1400, "hours": "08:00–22:00", "tz": "Europe/Berlin", "sports": ["boxing", "fitness"]}, True),
    ("+491510000021", {"name": "Volkspark Friedrichshain", "type": "free_outdoor", "address": "Friedrichshain, Berlin", "lat": 52.528, "lon": 13.430, "price_cents": 0, "sports": ["running", "fitness", "yoga"]}, True),
    ("+491510000121", {"name": "Padel Box Berlin", "type": "paid", "address": "Revaler Str. 99, Berlin", "lat": 52.508, "lon": 13.455, "price_cents": 2400, "indoor": True, "hours": "08:00–23:00", "tz": "Europe/Berlin", "sports": ["padel", "tennis"]}, True),
    ("+491510000021", {"name": "Neue Sporthalle am Park", "type": "paid", "address": "Parkweg 3, Berlin", "lat": 52.535, "lon": 13.405, "price_cents": 1600, "hours": "07:00–22:00", "tz": "Europe/Berlin", "sports": ["tennis", "fitness"]}, False),
]

# (телефон, имя, пол, уровень, lat, lon, район)
ATHLETES = [
    ("+491510000010", "Демо Спортсмен", "male", "intermediate", 52.520, 13.405, "Berlin"),
    ("+491510000101", "Лена Фишер", "female", "intermediate", 52.514, 13.360, "Tiergarten"),
    ("+491510000102", "Тимур Алиев", "male", "advanced", 52.520, 13.400, "Mitte"),
    ("+491510000103", "Мария Шмидт", "female", "beginner", 52.505, 13.430, "Kreuzberg"),
]


def ensure_trainer(admin, data, publish=True):
    phone, name, sports, price, lat, lon, bio, places, cgender, levels = data
    h, me = login(phone, name)
    call("PUT", "/trainer-profile", h, json={"bio": bio, "experience_months": 96, "price_cents": price, "radius_km": 12, "sports": sports, "base_lat": lat, "base_lon": lon, "places": places, "client_gender": cgender, "levels": levels})
    call("PUT", "/availability", h, params={"owner_type": "trainer", "owner_id": me["id"]}, json=[{"weekday": d, "start_min": 7 * 60, "end_min": 22 * 60} for d in range(7)])
    if publish:
        visit = call("POST", "/admin/visits", admin, json={"target_type": "trainer", "target_id": me["id"], "courier_partner": "Demo Berlin"})
        call("POST", f"/admin/visits/{visit['id']}/result", admin, json={"result": "done"})
        safe("POST", f"/admin/moderation/trainers/{me['id']}", admin, json={"action": "publish"})
    return h, me


def ensure_venue(admin, owner_h, body, publish=True):
    mine = call("GET", "/me/venues", owner_h)
    existing = next((v for v in mine if v["name"] == body["name"]), None)
    if existing:
        return existing
    v = call("POST", "/venues", owner_h, json=body)
    if body["type"] != "free_outdoor":
        call("PUT", "/availability", owner_h, params={"owner_type": "venue", "owner_id": v["id"]}, json=[{"weekday": d, "start_min": 7 * 60, "end_min": 23 * 60} for d in range(7)])
    if publish:
        call("POST", f"/admin/moderation/venues/{v['id']}", admin, json={"action": "publish"})
    return v


if not ONLY_SESSIONS:
    admin, _ = login("+490000000001", "Админ")
    for item in TRAINERS:
        ensure_trainer(admin, item, publish=True)
    _, pending_trainer_me = ensure_trainer(admin, PENDING_TRAINER, publish=False)

    owners, venue_objs = {}, {}
    for phone, body, publish in VENUES:
        if phone not in owners:
            owners[phone] = login(phone, "Padel Box GmbH" if phone.endswith("121") else "Tennis Club Mitte")[0]
        venue_objs[body["name"]] = ensure_venue(admin, owners[phone], body, publish)

    for phone, name, gender, level, lat, lon, label in ATHLETES:
        h, _ = login(phone, name)
        call("PATCH", "/me", h, json={"gender": gender, "level": level, "home_lat": lat, "home_lon": lon, "home_label": label})

    # визиты для очереди админа: очная проверка ещё не завершена
    call("POST", "/admin/visits", admin, json={"target_type": "trainer", "target_id": pending_trainer_me["id"], "courier_partner": "Demo Visits"})
    call("POST", "/admin/visits", admin, json={"target_type": "venue", "target_id": venue_objs["Neue Sporthalle am Park"]["id"], "courier_partner": "Demo Visits"})


def seed_sessions():
    """Заявки во всех статусах: подтверждённые, ожидающие тренера/площадку/спортсмена, встречная и отказ."""
    from datetime import datetime, timedelta, timezone
    from zoneinfo import ZoneInfo

    berlin = ZoneInfo("Europe/Berlin")

    def when(days: int, hour: int) -> str:
        d = (datetime.now(berlin) + timedelta(days=days)).replace(hour=hour, minute=0, second=0, microsecond=0)
        return d.astimezone(timezone.utc).isoformat()

    people = {}
    for phone, name in [("+491510000010", "Демо Спортсмен"), ("+491510000101", "Лена Фишер"), ("+491510000102", "Тимур Алиев"), ("+491510000103", "Мария Шмидт")]:
        people[phone], _ = login(phone, name)
    trainers_by_name = {}
    for phone, name, *_ in TRAINERS:
        trainers_by_name[name] = login(phone, name)[0]
    owners = {}
    for phone in {v[0] for v in VENUES}:
        owners[phone] = login(phone, "Padel Box GmbH" if phone.endswith("121") else "Tennis Club Mitte")[0]
    venue_rows = call("GET", "/venues", people["+491510000010"], params={"lat": 52.52, "lon": 13.405, "radius_km": 25, "limit": 300})
    venues = {v["name"]: v for v in venue_rows}
    all_trainers = {t["name"]: t for t in call("GET", "/trainers", people["+491510000010"], params={"lat": 52.52, "lon": 13.405, "radius_km": 25})}

    def venue_owner(name):
        if name == "Padel Box Berlin":
            return owners["+491510000121"]
        return owners["+491510000021"]

    def start(athlete_phone, trainer, venue, sport, days, hour, dur=60, weeks=1, full=True):
        body = {"trainer_id": all_trainers[trainer]["id"], "venue_id": venues[venue]["id"], "sport": sport, "start_at": when(days, hour), "duration_min": dur, "weeks": weeks, "level": "intermediate"}
        r = c.post(BASE + "/requests", headers=people[athlete_phone], json=body)
        if r.status_code == 409:
            return None
        if r.is_error:
            sys.exit(f"POST /requests {trainer}/{venue} -> {r.status_code}: {r.text[:300]}")
        req = r.json()
        if full:
            call("POST", f"/requests/{req['id']}/decision", trainers_by_name[trainer], json={"decision": "agree"})
            if venues[venue]["type"] != "free_outdoor":
                call("POST", f"/requests/{req['id']}/decision", venue_owner(venue), json={"decision": "agree"})
            call("POST", f"/requests/{req['id']}/decision", people[athlete_phone], json={"decision": "agree"})
        return req

    # подтверждённые занятия по всем спортсменам
    start("+491510000010", "Анна Мюллер", "Tennis Club Mitte", "tennis", 2, 18)
    start("+491510000010", "Анна Мюллер", "Tennis Club Mitte", "padel", 4, 10, 90, 4)
    start("+491510000010", "Marco Rossi", "Tiergarten, Spielwiese", "running", 6, 9)
    start("+491510000010", "Давид Кляйн", "Boxring Kreuzberg", "fitness", 3, 19)
    start("+491510000010", "Олег Петров", "Schwimmhalle Mitte", "swimming", 5, 17)
    start("+491510000101", "Анна Мюллер", "Tennis Club Mitte", "tennis", 3, 10)
    start("+491510000101", "Лена Краузе", "Fit Studio Berlin", "yoga", 5, 18)
    start("+491510000101", "Сара Нойман", "Fit Studio Berlin", "yoga", 7, 12)
    start("+491510000101", "Marco Rossi", "Volkspark Friedrichshain", "running", 9, 9)
    start("+491510000102", "Давид Кляйн", "Boxring Kreuzberg", "boxing", 4, 20)
    start("+491510000102", "Олег Петров", "Schwimmhalle Mitte", "swimming", 6, 7)
    start("+491510000102", "Анна Мюллер", "Tennis Club Mitte", "tennis", 8, 18)
    start("+491510000102", "Marco Rossi", "Tiergarten, Spielwiese", "running", 10, 8)
    start("+491510000103", "Лена Краузе", "Fit Studio Berlin", "yoga", 3, 12)
    start("+491510000103", "Сара Нойман", "Fit Studio Berlin", "yoga", 6, 17)
    start("+491510000103", "Анна Мюллер", "Tennis Club Mitte", "tennis", 9, 14)

    # разные статусы
    sent = start("+491510000103", "Сара Нойман", "Fit Studio Berlin", "yoga", 11, 18, full=False)
    agreed = start("+491510000101", "Анна Мюллер", "Tennis Club Mitte", "tennis", 12, 11, full=False)
    if agreed:
        call("POST", f"/requests/{agreed['id']}/decision", trainers_by_name["Анна Мюллер"], json={"decision": "agree"})
    venue_ready = start("+491510000102", "Анна Мюллер", "Tennis Club Mitte", "padel", 12, 13, full=False)
    if venue_ready:
        call("POST", f"/requests/{venue_ready['id']}/decision", trainers_by_name["Анна Мюллер"], json={"decision": "agree"})
        call("POST", f"/requests/{venue_ready['id']}/decision", venue_owner("Tennis Club Mitte"), json={"decision": "agree"})
    counter = start("+491510000103", "Анна Мюллер", "Tennis Club Mitte", "tennis", 13, 10, full=False)
    if counter:
        call("POST", f"/requests/{counter['id']}/decision", trainers_by_name["Анна Мюллер"], json={"decision": "counter", "proposed_start_at": when(13, 11)})
    declined = start("+491510000101", "Marco Rossi", "Tiergarten, Spielwiese", "running", 13, 9, full=False)
    if declined:
        call("POST", f"/requests/{declined['id']}/decision", trainers_by_name["Marco Rossi"], json={"decision": "decline"})

    print("OK: demo sessions created (16 confirmed + 5 в разных статусах).")


def seed_chats():
    """Личные сообщения: у тренеров и спортсменов есть непрочитанные."""
    def open_chat(who_h, other_id):
        return call("POST", "/chats", who_h, json={"user_id": other_id})["id"]

    athletes = {
        "+491510000010": login("+491510000010", "Демо Спортсмен")[0],
        "+491510000101": login("+491510000101", "Лена Фишер")[0],
        "+491510000102": login("+491510000102", "Тимур Алиев")[0],
        "+491510000103": login("+491510000103", "Мария Шмидт")[0],
    }
    tr = {}
    for phone, name, *_ in TRAINERS:
        tr[name] = login(phone, name)
    chats = [
        ("+491510000010", "Анна Мюллер", [("a", "Здравствуйте! Подскажите, ракетку приносить свою?"), ("t", "Да, лучше свою. Пару мячей дам."), ("a", "Отлично, увидимся во вторник.")]),
        ("+491510000101", "Лена Краузе", [("a", "Можно перенести йогу на час позже?"), ("t", "Да, в 19:00 свободно.")]),
        ("+491510000102", "Давид Кляйн", [("t", "Не забудьте бинты и воду на тренировку."), ("a", "Спасибо, буду.")]),
        ("+491510000103", "Сара Нойман", [("a", "Я новичок, коврик нужен?"), ("t", "Коврики есть, приходите пораньше."), ("a", "Хорошо!")]),
    ]
    for phone, trainer, msgs in chats:
        h, me = tr[trainer]
        chat_id = open_chat(athletes[phone], me["id"])
        for side, text in msgs:
            call("POST", f"/chats/{chat_id}/messages", athletes[phone] if side == "a" else h, json={"text": text})
    print("OK: chats seeded (4 диалога, есть непрочитанные).")


def seed_venue_reviews(admin):
    """Отзывы о площадках: часть публикуем, один оставляем в очереди модерации."""
    reviewers = [
        ("+491510000101", "Fit Studio Berlin", 5, ["equipment", "clean"], "Просторный зал, всё есть. Приятно тренироваться."),
        ("+491510000102", "Tennis Club Mitte", 4, ["coating", "lighting"], "Хорошие корты, вечером отличное освещение."),
        ("+491510000103", "Tiergarten, Spielwiese", 5, ["spacious", "clean"], "Идеально для пробежек, много места."),
        ("+491510000010", "Schwimmhalle Mitte", 4, ["showers", "convenient"], "Чистая вода, удобно добираться."),
    ]
    venues = {v["name"]: v for v in call("GET", "/venues", admin, params={"lat": 52.52, "lon": 13.405, "radius_km": 25, "limit": 300})}
    for i, (phone, venue, stars, tags, text) in enumerate(reviewers):
        h, _ = login(phone, {v[0]: v[1] for v in ATHLETES}[phone])
        r = c.post(BASE + f"/venues/{venues[venue]['id']}/reviews", headers=h, json={"stars": stars, "tags": tags, "text": text})
        if r.status_code == 409:
            continue
        if r.is_error:
            sys.exit(f"POST review {venue} -> {r.status_code}: {r.text[:300]}")
        if venue != "Schwimmhalle Mitte":  # один отзыв остаётся в очереди админа
            call("POST", f"/admin/moderation/venue_reviews/{r.json()['id']}", admin, json={"action": "publish"})
    print("OK: venue reviews seeded (3 опубликованы, 1 в очереди).")


seed_sessions()
seed_chats()
if not ONLY_SESSIONS:
    seed_venue_reviews(admin)
    print("OK: demo data created.\n  админ +490000000001, спортсмены +491510000010/101/102/103,\n  тренеры +491510000011/012/013/111/112/113, площадка +491510000021/121")
