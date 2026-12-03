"""Портреты тренеров и отзывы для демо. Запускать после seed_demo.py.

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

from app.db import SessionLocal  # noqa: E402
from app.models import Participation, Review, SessionInstance, SessionRequest, TrainerProfile, User, utcnow  # noqa: E402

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
    req = SessionRequest(athlete_id=athlete.id, trainer_id=trainer.id, sport=sport, start_at=start, status="confirmed",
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


upload_avatars()
print(f"OK: portraits uploaded, reviews added: {add_reviews()}")
