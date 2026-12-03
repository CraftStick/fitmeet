"""Портреты тренеров, отзывы о тренерах и площадках для демо. Запускать после seed_demo.py.

    DATABASE_URL=<та же база, что у сервера> python scripts/seed_media.py http://localhost:8000

Портреты — рисунки из scripts/demo_media, загружаются через публичное API.
Отзывы пишутся прямо в базу: через API отзыв можно оставить только после проведённого занятия.
Только для демо, на боевой базе не запускать.
"""
import sys
from datetime import timedelta
from pathlib import Path

import httpx
from sqlalchemy import select

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app import wallet  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.models import Availability, Participation, Payout, Review, SessionInstance, SessionRequest, TrainerProfile, User, Venue, VenueReview, utcnow  # noqa: E402

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000").rstrip("/") + "/api/v1"
TRAINERS = {"+491510000011": "anna", "+491510000012": "marco", "+491510000013": "lena"}
DEMO_ATHLETE = "+491510000010"

# телефон тренера -> (вид спорта, [(имя автора, оценка, метки, текст, сколько дней назад)])
REVIEWS = {
    "+491510000011": ("tennis", [
        ("Ольга", 5, ["professional", "punctual"], "Анна за три занятия поставила мне подачу. Объясняет спокойно и по делу.", 6),
        ("Jonas", 5, ["friendly", "professional"], "Отличные тренировки, всегда понятно, над чем работаем.", 19),
        ("Мария", 4, ["punctual", "convenient"], "Всё понравилось, корт удобно расположен. Хотелось бы больше вечерних окон.", 34),
        ("Daniel", 5, ["professional"], "Играю у Анны в падел второй месяц, прогресс заметен.", 52),
    ]),
    "+491510000012": ("running", [
        ("Игорь", 5, ["friendly", "punctual"], "Первые 5 км без остановки. Марко отлично держит темп и настрой.", 9),
        ("Sophie", 4, ["professional"], "Хорошая программа и разминка. Тренировки в парке бодрят.", 27),
        ("Павел", 5, ["friendly", "convenient"], "Гибко подстраивается под график.", 41),
    ]),
    "+491510000013": ("yoga", [
        ("Екатерина", 5, ["friendly", "clean"], "Очень бережный подход для новичков. Ухожу с занятий отдохнувшей.", 4),
        ("Laura", 5, ["professional", "clean"], "Чистый зал, спокойная атмосфера, внимательно следит за техникой.", 23),
        ("Анна", 4, ["punctual"], "Хорошие занятия, иногда сложно попасть в удобное время.", 47),
    ]),
}


# Выдуманные площадки только для демо: приписывать выдуманные отзывы настоящим заведениям из OSM не нужно
DEMO_VENUES = [
    {"name": "Padel Arena", "type": "paid", "address": "Mitte, Berlin", "indoor": True, "lat": 52.5206, "lon": 13.4058, "price_cents": 2200, "hours": "08:00–23:00", "sports": ["padel", "tennis"]},
    {"name": "Yoga Loft", "type": "fitness_center", "address": "Mitte, Berlin", "indoor": True, "lat": 52.5191, "lon": 13.4032, "price_cents": 1100, "hours": "07:00–21:00", "sports": ["yoga", "fitness"]},
    {"name": "Футбольная коробка", "type": "free_outdoor", "address": "Mitte, Berlin", "indoor": False, "lat": 52.5214, "lon": 13.4071, "price_cents": 0, "hours": "", "sports": ["football"]},
]

# площадка -> [(имя автора, оценка, метки, текст, сколько дней назад)]
VENUE_REVIEWS = {
    "Padel Arena": [
        ("Игорь", 5, ["coating", "lighting", "showers"], "Свежее покрытие и яркий свет, вечером играть одно удовольствие.", 3),
        ("Sophie", 4, ["clean", "equipment"], "Ракетки напрокат в хорошем состоянии. В раздевалке тесновато.", 16),
        ("Павел", 3, ["crowded"], "Корты отличные, но в выходные всё занято, бронировать надо заранее.", 29),
    ],
    "Yoga Loft": [
        ("Екатерина", 5, ["clean", "spacious"], "Светлый просторный зал, коврики чистые, тихо.", 5),
        ("Laura", 4, ["clean", "convenient"], "Удобно добираться после работы. Хотелось бы второй душ.", 22),
    ],
    "Футбольная коробка": [
        ("Jonas", 4, ["convenient", "lighting"], "Хорошая бесплатная площадка, по вечерам горит свет.", 2),
        ("Daniel", 3, ["crowded"], "После шести вечера приходится ждать своей очереди. Сетка на воротах порвана.", 12),
        ("Игорь", 5, ["spacious"], "Играем тут по субботам, места хватает на две команды.", 25),
    ],
    "Tennis Club Mitte": [
        ("Ольга", 5, ["coating", "showers", "clean"], "Корты ухожены, душ и раздевалки в порядке.", 7),
        ("Мария", 4, ["convenient"], "Рядом с метро. Цена чуть выше средней, но того стоит.", 31),
        ("Daniel", 5, ["equipment", "lighting"], "Хорошее освещение на всех кортах.", 44),
    ],
    "Fit Studio Berlin": [
        ("Павел", 5, ["equipment", "spacious"], "Много свободных весов, очередей почти нет.", 8),
        ("Анна", 3, ["crowded"], "В час пик людно и душно, днём всё отлично.", 18),
    ],
    "Tiergarten, Spielwiese": [
        ("Мария", 5, ["spacious", "convenient"], "Много зелени и места, идеально для йоги на траве.", 10),
        ("Игорь", 4, ["spacious"], "Отличное место для пробежки. После дождя бывает грязно.", 36),
    ],
}


def add_venue_reviews() -> int:
    added = 0
    with SessionLocal() as db:
        owner = db.scalar(select(User).where(User.phone == "+491510000021"))
        for body in DEMO_VENUES:
            if not db.scalar(select(Venue.id).where(Venue.name == body["name"])):
                db.add(Venue(**body, owner_id=None if body["type"] == "free_outdoor" else owner.id, submitted_by=owner.id, moderation_status="published"))
        db.flush()
        for body in DEMO_VENUES:
            v = db.scalar(select(Venue).where(Venue.name == body["name"]))
            if v.type != "free_outdoor" and not db.scalar(select(Availability.id).where(Availability.owner_type == "venue", Availability.owner_id == v.id)):
                db.add_all(Availability(owner_type="venue", owner_id=v.id, weekday=d, start_min=7 * 60, end_min=23 * 60) for d in range(7))
        phones: dict[str, str] = {}
        for venue_name, rows in VENUE_REVIEWS.items():
            venue = db.scalar(select(Venue).where(Venue.name == venue_name, Venue.source == "user"))
            if venue is None:
                continue
            for name, stars, tags, text, days_ago in rows:
                phone = phones.setdefault(name, f"+4915100003{len(phones) + 1:02d}")
                author = user(db, phone, name)
                if db.scalar(select(VenueReview.id).where(VenueReview.venue_id == venue.id, VenueReview.author_id == author.id)):
                    continue
                db.add(VenueReview(venue_id=venue.id, author_id=author.id, stars=stars, tags=tags, text=text,
                                   moderation_status="published", created_at=utcnow() - timedelta(days=days_ago)))
                added += 1
        db.commit()
    return added


def add_payouts() -> int:
    """Пара выводов для демо: у Анны уже выполненный, у Марко ждёт админа."""
    plan = [("+491510000011", 9000, "bank", "4821", "paid", 12), ("+491510000012", 3000, "card", "7306", "processing", 1)]
    added = 0
    with SessionLocal() as db:
        for phone, amount, method, last4, status, days_ago in plan:
            u = db.scalar(select(User).where(User.phone == phone))
            if u is None or db.scalar(select(Payout.id).where(Payout.user_id == u.id)) or wallet.balance(db, u)["available_cents"] < amount:
                continue
            when = utcnow() - timedelta(days=days_ago)
            db.add(Payout(user_id=u.id, amount_cents=amount, method=method, last4=last4, status=status, created_at=when, processed_at=when if status == "paid" else None))
            added += 1
        db.commit()
    return added


def add_open_requests() -> int:
    """Незакрытые заявки демо-спортсмена на разных шагах согласования, чтобы было что показать на шкале."""
    c = httpx.Client(timeout=15)

    def login(phone: str) -> dict:
        code = c.post(f"{BASE}/auth/otp/request", json={"phone": phone}).json()["dev_code"]
        token = c.post(f"{BASE}/auth/otp/verify", json={"phone": phone, "code": code}).json()["access_token"]
        return {"Authorization": "Bearer " + token}

    with SessionLocal() as db:
        athlete = db.scalar(select(User).where(User.phone == DEMO_ATHLETE))
        if athlete is None:
            return 0
        active = ("sent", "counter", "trainer_agreed", "venue_agreed")
        if db.scalar(select(SessionRequest.id).where(SessionRequest.athlete_id == athlete.id, SessionRequest.status.in_(active))):
            return 0
        ids = {name: db.scalar(select(User.id).where(User.phone == phone)) for phone, name in TRAINERS.items()}
        venues = {v.name: v.id for v in db.scalars(select(Venue).where(Venue.source == "user"))}
    ath = login(DEMO_ATHLETE)
    trainers = {"anna": login("+491510000011"), "marco": login("+491510000012")}
    owner = login("+491510000021")
    # (тренер, площадка, спорт, через сколько дней, кто уже согласился)
    plan = [("marco", "Tiergarten, Spielwiese", "running", 8, []),
            ("anna", "Padel Arena", "padel", 9, ["trainer"]),
            ("anna", "Tennis Club Mitte", "tennis", 11, ["trainer", "venue"])]
    added = 0
    for trainer, venue, sport, days, agreed in plan:
        day = (utcnow() + timedelta(days=days)).replace(hour=0, minute=0, second=0, microsecond=0)
        free = c.get(f"{BASE}/trainers/{ids[trainer]}/slots", headers=ath,
                     params={"from": day.isoformat() + "Z", "to": (day + timedelta(days=1)).isoformat() + "Z", "venue_id": venues[venue]}).json()
        if not free:
            continue
        r = c.post(f"{BASE}/requests", headers=ath, json={"trainer_id": ids[trainer], "venue_id": venues[venue], "sport": sport,
                                                          "start_at": free[len(free) // 2], "duration_min": 60, "level": "intermediate"})
        r.raise_for_status()
        for who in agreed:
            headers = trainers[trainer] if who == "trainer" else owner
            c.post(f"{BASE}/requests/{r.json()['id']}/decision", headers=headers, json={"decision": "agree"}).raise_for_status()
        added += 1
    return added


def upload_avatars() -> None:
    c = httpx.Client(timeout=15)
    for phone, name in TRAINERS.items():
        code = c.post(f"{BASE}/auth/otp/request", json={"phone": phone}).json()["dev_code"]
        token = c.post(f"{BASE}/auth/otp/verify", json={"phone": phone, "code": code}).json()["access_token"]
        r = c.put(f"{BASE}/me/avatar", content=(ROOT / "scripts" / "demo_media" / f"{name}.jpg").read_bytes(),
                  headers={"Authorization": "Bearer " + token, "Content-Type": "image/jpeg"})
        r.raise_for_status()


def user(db, phone: str, name: str) -> User:
    u = db.scalar(select(User).where(User.phone == phone))
    if u is None:
        u = User(phone=phone, name=name)
        db.add(u)
        db.flush()
    return u


def past_session(db, athlete: User, trainer: User, sport: str, days_ago: int) -> SessionInstance:
    price = db.get(TrainerProfile, trainer.id).price_cents
    start = (utcnow() - timedelta(days=days_ago)).replace(hour=16, minute=0, second=0, microsecond=0)
    req = SessionRequest(athlete_id=athlete.id, trainer_id=trainer.id, sport=sport, start_at=start, status="done",
                         trainer_price_cents=price, last_activity_at=start, created_at=start - timedelta(days=3))
    db.add(req)
    db.flush()
    for party, who in (("athlete", athlete), ("trainer", trainer)):
        db.add(Participation(request_id=req.id, party=party, user_id=who.id, decision="agreed", decided_at=req.created_at))
    inst = SessionInstance(request_id=req.id, starts_at=start, status="done")
    db.add(inst)
    db.flush()
    return inst


def add_reviews() -> int:
    added = 0
    with SessionLocal() as db:
        n = 0
        for phone, (sport, rows) in REVIEWS.items():
            trainer = db.scalar(select(User).where(User.phone == phone))
            if trainer is None:
                sys.exit("Тренеры не найдены: сначала запустите seed_demo.py на этой же базе")
            for name, stars, tags, text, days_ago in rows:
                n += 1
                author = user(db, f"+4915100002{n:02d}", name)
                if db.scalar(select(Review.id).where(Review.author_id == author.id, Review.trainer_id == trainer.id)):
                    continue  # уже добавлен прошлым запуском
                inst = past_session(db, author, trainer, sport, days_ago)
                db.add(Review(instance_id=inst.id, author_id=author.id, trainer_id=trainer.id, stars=stars, tags=tags, text=text,
                              moderation_status="published", created_at=inst.starts_at + timedelta(hours=3)))
                added += 1
        # Одно проведённое занятие без отзыва у демо-спортсмена: на нём можно показать, как оставить отзыв
        athlete = db.scalar(select(User).where(User.phone == DEMO_ATHLETE))
        anna = db.scalar(select(User).where(User.phone == "+491510000011"))
        if athlete and not db.scalar(select(SessionInstance.id).join(SessionRequest, SessionRequest.id == SessionInstance.request_id)
                                     .where(SessionRequest.athlete_id == athlete.id, SessionInstance.status == "done")):
            past_session(db, athlete, anna, "tennis", 2)
        db.commit()
    return added


# Занятий демо-спортсмена по прошлым неделям (от дальней к прошлой): чтобы графики на главной было на что посмотреть
HISTORY = [1, 2, 1, 3, 2, 2, 3]


def add_history() -> int:
    with SessionLocal() as db:
        athlete = db.scalar(select(User).where(User.phone == DEMO_ATHLETE))
        if athlete is None:
            return 0
        monday = utcnow().date() - timedelta(days=utcnow().weekday())
        old = db.scalars(select(SessionInstance.id).join(SessionRequest, SessionRequest.id == SessionInstance.request_id)
                         .where(SessionRequest.athlete_id == athlete.id, SessionInstance.status == "done",
                                SessionInstance.starts_at < utcnow() - timedelta(days=utcnow().weekday() + 1))).all()
        if len(old) >= 5:
            return 0  # история уже есть
        added = 0
        for i, count in enumerate(HISTORY):
            start_of_week = monday - timedelta(weeks=len(HISTORY) - i)
            for k in range(count):
                phone, sport = (("+491510000011", "tennis"), ("+491510000012", "running"), ("+491510000011", "padel"))[(i + k) % 3]
                trainer = db.scalar(select(User).where(User.phone == phone))
                day = start_of_week + timedelta(days=1 + 2 * k)
                past_session(db, athlete, trainer, sport, (utcnow().date() - day).days)
                added += 1
        db.commit()
        return added


upload_avatars()
print(f"OK: portraits uploaded, trainer reviews added: {add_reviews()}, venue reviews added: {add_venue_reviews()}, open requests: {add_open_requests()}, payouts: {add_payouts()}, history: {add_history()}")
