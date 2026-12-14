"""История для демо: прошедшие занятия, отзывы и выплаты.

Пишет напрямую в базу того же экземпляра, что и API. Запускать после seed_demo.py:

    DATABASE_URL="sqlite:///./fitmeet-demo.db" python scripts/seed_history.py

Скрипт идемпотентен: повторный запуск не создаёт дубликаты.
"""
import sys
from datetime import timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select  # noqa: E402

from app.db import Base, SessionLocal, engine  # noqa: E402
from app.models import (  # noqa: E402
    Participation, Payout, Review, SessionInstance, SessionRequest, TrainerProfile, User, Venue, utcnow,
)

if engine.url.get_backend_name() == "sqlite":
    Base.metadata.create_all(engine)

# (спортсмен, тренер, площадка, спорт, сколько дней назад, час, звёзды, статус отзыва, текст)
HISTORY = [
    ("+491510000010", "+491510000011", "Tennis Club Mitte", "tennis", 7, 18, 5, "published", "Анна подробно разобрала подачу, стало гораздо стабильнее."),
    ("+491510000010", "+491510000012", "Tiergarten, Spielwiese", "running", 5, 9, 5, "published", "Отличная беговая техника, комфортный темп."),
    ("+491510000101", "+491510000013", "Fit Studio Berlin", "yoga", 4, 18, 4, "pending", "Мягкая практика, подойдёт после работы."),
    ("+491510000102", "+491510000112", "Boxring Kreuzberg", "fitness", 3, 19, 5, "published", "Силовая часть сильная, но без перегибов."),
    ("+491510000103", "+491510000011", "Tennis Club Mitte", "tennis", 2, 14, 4, "published", "Понятные объяснения для новичка."),
    ("+491510000101", "+491510000111", "Fit Studio Berlin", "yoga", 6, 12, None, None, ""),
    ("+491510000102", "+491510000113", "Schwimmhalle Mitte", "swimming", 8, 7, 5, "published", "Поставил технику брасса за пару занятий."),
]

TAGS = [["punctual", "friendly"], ["professional"], ["friendly"], ["professional", "punctual"], ["friendly"], [], ["professional"]]

# (телефон, сумма, статус, способ, last4)
PAYOUTS = [
    ("+491510000011", 3000, "processing", "card", "4242"),
    ("+491510000011", 2000, "paid", "bank", "7788"),
    ("+491510000012", 1000, "processing", "card", "5151"),
    ("+491510000021", 3000, "processing", "bank", "9090"),
    ("+491510000021", 2000, "paid", "card", "3333"),
]


def main() -> None:
    with SessionLocal() as db:
        users = {u.phone: u for u in db.scalars(select(User))}
        venues = {v.name: v for v in db.scalars(select(Venue))}
        created = reviews = payouts = 0
        for index, (aphone, tphone, vname, sport, days, hour, stars, moderation, text) in enumerate(HISTORY):
            athlete, trainer, venue = users.get(aphone), users.get(tphone), venues.get(vname)
            profile = db.get(TrainerProfile, trainer.id) if trainer else None
            if not (athlete and trainer and venue and profile):
                print(f"skip: нет данных для {aphone} / {tphone} / {vname}")
                continue
            start = (utcnow() - timedelta(days=days)).replace(hour=hour, minute=0, second=0, microsecond=0)
            exists = db.scalar(select(SessionRequest.id).where(
                SessionRequest.athlete_id == athlete.id, SessionRequest.trainer_id == trainer.id,
                SessionRequest.venue_id == venue.id, SessionRequest.start_at == start,
            ))
            if exists:
                continue
            req = SessionRequest(
                athlete_id=athlete.id, trainer_id=trainer.id, venue_id=venue.id, sport=sport,
                start_at=start, duration_min=60, weeks=1, status="confirmed",
                trainer_price_cents=profile.price_cents, venue_price_cents=venue.price_cents, currency="EUR",
                last_activity_at=start, created_at=start - timedelta(days=3),
            )
            db.add(req)
            db.flush()
            db.add_all([
                Participation(request_id=req.id, party="athlete", user_id=athlete.id, decision="agreed", decided_at=start - timedelta(days=3)),
                Participation(request_id=req.id, party="trainer", user_id=trainer.id, decision="agreed", decided_at=start - timedelta(days=3)),
            ])
            if venue.owner_id is not None and venue.type != "free_outdoor":
                db.add(Participation(request_id=req.id, party="venue", user_id=venue.owner_id, decision="agreed", decided_at=start - timedelta(days=3)))
            inst = SessionInstance(request_id=req.id, starts_at=start, status="done")
            db.add(inst)
            db.flush()
            created += 1
            if stars:
                db.add(Review(
                    instance_id=inst.id, author_id=athlete.id, trainer_id=trainer.id, venue_id=venue.id,
                    stars=stars, tags=TAGS[index % len(TAGS)], text=text,
                    moderation_status=moderation or "pending", created_at=start + timedelta(hours=2),
                ))
                reviews += 1
        for phone, amount, status, method, last4 in PAYOUTS:
            user = users.get(phone)
            if not user:
                continue
            exists = db.scalar(select(Payout.id).where(Payout.user_id == user.id, Payout.amount_cents == amount, Payout.status == status))
            if exists:
                continue
            db.add(Payout(user_id=user.id, amount_cents=amount, currency="EUR", method=method, last4=last4,
                          status=status, processed_at=utcnow() if status == "paid" else None))
            payouts += 1
        db.commit()
    print(f"OK: история — занятий {created}, отзывов {reviews}, выплат {payouts}.")


if __name__ == "__main__":
    main()
