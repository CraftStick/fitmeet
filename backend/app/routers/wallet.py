"""Кошелёк: заработок и вывод средств у тренера и площадки, история платежей у спортсмена."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import wallet
from ..db import get_db
from ..models import Payout, User
from ..schemas import PayoutIn, PayoutOut
from ..security import current_user

router = APIRouter(tags=["wallet"])


@router.get("/wallet")
def get_wallet(db: Session = Depends(get_db), user: User = Depends(current_user)):
    earnings = None
    if wallet.earns(db, user):
        earnings = wallet.balance(db, user)
        earnings["payouts"] = [PayoutOut.model_validate(p) for p in earnings["payouts"]]
    payments = wallet.payment_items(db, user)
    return {
        "currency": wallet.CURRENCY, "min_payout_cents": wallet.MIN_PAYOUT_CENTS, "earnings": earnings,
        "payments": {"paid_cents": sum(i["amount_cents"] for i in payments if i["state"] == "earned"),
                     "upcoming_cents": sum(i["amount_cents"] for i in payments if i["state"] == "upcoming"), "items": payments},
    }


@router.post("/wallet/payouts", response_model=PayoutOut, status_code=201)
def create_payout(body: PayoutIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    db.scalar(select(User).where(User.id == user.id).with_for_update())  # две заявки разом не должны вывести одно и то же
    if not wallet.earns(db, user):
        raise HTTPException(403, "Вывод доступен тренерам и владельцам площадок")
    if body.amount_cents < wallet.MIN_PAYOUT_CENTS:
        raise HTTPException(422, {"code": "too_small", "message": f"Минимальная сумма вывода {wallet.MIN_PAYOUT_CENTS // 100} €"})
    if body.amount_cents > wallet.balance(db, user)["available_cents"]:
        raise HTTPException(409, {"code": "not_enough", "message": "На балансе меньше этой суммы"})
    payout = Payout(user_id=user.id, amount_cents=body.amount_cents, currency=wallet.CURRENCY, method=body.method, last4=body.last4)
    db.add(payout)
    db.commit()
    return payout
