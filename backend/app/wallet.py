"""Кошелёк. Баланс не хранится, а считается из занятий и выплат: расхождениям взяться неоткуда.

Тренеру и площадке занятие засчитывается, когда оно прошло, либо если спортсмен отменил его слишком поздно.
Оплата в приложении имитируется: настоящие деньги никуда не переводятся.
"""
from datetime import timedelta

from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from .models import Participation, Payout, SessionInstance, SessionRequest, TrainerProfile, User, Venue, utcnow

MIN_PAYOUT_CENTS = 1000
CURRENCY = "EUR"


def state_of(inst: SessionInstance, req: SessionRequest) -> str | None:
    """earned: деньги заработаны; upcoming: занятие впереди; refunded: отменено без списания."""
    if inst.status == "cancelled":
        return "earned" if inst.late_cancel and inst.cancelled_by == req.athlete_id else "refunded"
    over = inst.starts_at + timedelta(minutes=req.duration_min) < utcnow()
    return "earned" if inst.status == "done" or over else "upcoming"


def _item(inst, req, amount: int, who: str) -> dict:
    return {"request_id": req.id, "sport": req.sport, "starts_at": inst.starts_at.isoformat() + "Z", "amount_cents": amount,
            "state": state_of(inst, req), "late": bool(inst.status == "cancelled" and inst.late_cancel and inst.cancelled_by == req.athlete_id), "who": who}


def _sessions(db: Session, *where):
    q = select(SessionInstance, SessionRequest).join(SessionRequest, SessionRequest.id == SessionInstance.request_id)
    return db.execute(q.where(*where).order_by(SessionInstance.starts_at.desc())).all()


def _name(db: Session, user_id: int) -> str:
    return getattr(db.get(User, user_id), "name", "")


def income_items(db: Session, user: User) -> list[dict]:
    items = [_item(i, r, r.trainer_price_cents, _name(db, r.athlete_id)) for i, r in _sessions(db, SessionRequest.trainer_id == user.id)]
    # площадке — только занятия, где согласие давал именно этот владелец
    mine = select(Participation.request_id).where(and_(Participation.party == "venue", Participation.user_id == user.id))
    for inst, req in _sessions(db, SessionRequest.id.in_(mine)):
        venue = db.get(Venue, req.venue_id)
        items.append(_item(inst, req, req.venue_price_cents, f"{venue.name if venue else ''} · {_name(db, req.athlete_id)}"))
    return sorted((i for i in items if i["amount_cents"] > 0 and i["state"] != "refunded"), key=lambda i: i["starts_at"], reverse=True)


def payment_items(db: Session, user: User) -> list[dict]:
    rows = _sessions(db, SessionRequest.athlete_id == user.id)
    items = [_item(i, r, r.trainer_price_cents + r.venue_price_cents, _name(db, r.trainer_id)) for i, r in rows]
    return [i for i in items if i["amount_cents"] > 0]


def balance(db: Session, user: User) -> dict:
    items = income_items(db, user)
    payouts = db.scalars(select(Payout).where(Payout.user_id == user.id).order_by(Payout.id.desc())).all()
    total = lambda state: sum(i["amount_cents"] for i in items if i["state"] == state)  # noqa: E731
    out = lambda status: sum(p.amount_cents for p in payouts if p.status == status)  # noqa: E731
    return {"available_cents": total("earned") - out("paid") - out("processing"), "upcoming_cents": total("upcoming"),
            "processing_cents": out("processing"), "paid_out_cents": out("paid"), "items": items, "payouts": payouts}


def earns(db: Session, user: User) -> bool:
    """Показывать ли кошелёк с выводом: тренер, владелец площадки или у кого уже есть выплаты."""
    return bool(db.get(TrainerProfile, user.id) or db.scalar(select(Venue.id).where(Venue.owner_id == user.id))
                or db.scalar(select(Payout.id).where(Payout.user_id == user.id)))
