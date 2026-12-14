"""Админ-панель: модерация, очная проверка, служебные задачи."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import AuditLog, Payout, Review, TrainerProfile, User, VerificationVisit, Venue, VenueClaim, VenueReview, utcnow
from ..schemas import ModerationIn, VenueOut, VisitIn, VisitOut, VisitResultIn
from ..security import admin_user
from ..delivery import deliver_pending
from ..workflow import expire_stale, mark_done, notify

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(admin_user)])


def _audit(db: Session, admin: User, action: str, target: str, **payload) -> None:
    db.add(AuditLog(actor_id=admin.id, action=action, target=target, payload=payload))


@router.get("/queue/{kind}")
def queue(kind: str, db: Session = Depends(get_db)):
    if kind == "venues":
        return [VenueOut.model_validate(v) for v in db.scalars(select(Venue).where(Venue.moderation_status == "pending").order_by(Venue.id))]
    if kind == "trainers":
        rows = db.execute(select(TrainerProfile, User).join(User, User.id == TrainerProfile.user_id).where(TrainerProfile.moderation_status == "pending"))
        return [{"id": u.id, "name": u.name, "sports": p.sports, "price_cents": p.price_cents, "verified_personally": p.verified_personally} for p, u in rows]
    if kind == "reviews":
        return [{"id": r.id, "trainer_id": r.trainer_id, "stars": r.stars, "tags": r.tags, "text": r.text} for r in db.scalars(select(Review).where(Review.moderation_status == "pending").order_by(Review.id))]
    if kind == "venue_reviews":
        rows = db.execute(select(VenueReview, Venue).join(Venue, Venue.id == VenueReview.venue_id).where(VenueReview.moderation_status == "pending").order_by(VenueReview.id))
        return [{"id": r.id, "venue_id": v.id, "venue_name": v.name, "stars": r.stars, "tags": r.tags, "text": r.text} for r, v in rows]
    if kind == "payouts":
        rows = db.execute(select(Payout, User).join(User, User.id == Payout.user_id).where(Payout.status == "processing").order_by(Payout.id))
        return [{"id": p.id, "user_name": u.name, "user_phone": u.phone, "amount_cents": p.amount_cents, "currency": p.currency, "method": p.method, "last4": p.last4} for p, u in rows]
    if kind == "claims":
        rows = db.execute(select(VenueClaim, Venue, User).join(Venue, Venue.id == VenueClaim.venue_id).join(User, User.id == VenueClaim.user_id).where(VenueClaim.status == "pending").order_by(VenueClaim.id))
        return [{"id": c.id, "venue_id": v.id, "venue_name": v.name, "venue_address": v.address, "user_name": u.name, "user_phone": u.phone, "note": c.note} for c, v, u in rows]
    raise HTTPException(404, "Неизвестная очередь")


@router.post("/moderation/{kind}/{item_id}")
def moderate(kind: str, item_id: int, body: ModerationIn, db: Session = Depends(get_db), admin: User = Depends(admin_user)):
    if body.action == "reject" and not body.reason.strip():
        raise HTTPException(422, "Укажите причину отказа")
    status = "published" if body.action == "publish" else "rejected"
    if kind == "claims":
        return _moderate_claim(db, admin, item_id, body)
    if kind == "payouts":
        return _moderate_payout(db, admin, item_id, body)
    if kind == "venues":
        item = db.get(Venue, item_id)
        author = item.submitted_by if item else None
        if item:
            item.reject_reason = body.reason if status == "rejected" else ""
    elif kind == "trainers":
        item = db.get(TrainerProfile, item_id)
        author = item_id
    elif kind in ("reviews", "venue_reviews"):
        item = db.get(Review if kind == "reviews" else VenueReview, item_id)
        author = item.author_id if item else None
        if item:
            item.reject_reason = body.reason if status == "rejected" else ""
    else:
        raise HTTPException(404, "Неизвестный тип")
    if item is None:
        raise HTTPException(404, "Элемент не найден")
    if item.moderation_status != "pending":
        raise HTTPException(409, "Уже обработано")
    if kind == "trainers" and status == "published" and not item.verified_personally:
        raise HTTPException(409, "Сначала завершите личную проверку тренера")
    item.moderation_status = status
    notify(db, author, f"moderation_{status}", kind=kind, item_id=item_id, reason=body.reason)
    _audit(db, admin, f"moderation_{status}", f"{kind}:{item_id}", reason=body.reason)
    db.commit()
    return {"id": item_id, "status": status}


@router.get("/visits", response_model=list[VisitOut])
def list_visits(status: str = "assigned", db: Session = Depends(get_db)):
    return db.scalars(select(VerificationVisit).where(VerificationVisit.status == status).order_by(VerificationVisit.id)).all()


def _moderate_claim(db: Session, admin: User, claim_id: int, body: ModerationIn) -> dict:
    claim = db.get(VenueClaim, claim_id)
    if claim is None:
        raise HTTPException(404, "Элемент не найден")
    if claim.status != "pending":
        raise HTTPException(409, "Уже обработано")
    venue = db.get(Venue, claim.venue_id)
    if body.action == "publish":
        if venue.owner_id is not None:
            raise HTTPException(409, "У площадки уже есть владелец")
        claim.status = "approved"
        venue.owner_id = claim.user_id
        owner = db.get(User, claim.user_id)
        if "venue" not in owner.roles:
            owner.roles = [*owner.roles, "venue"]
        notify(db, claim.user_id, "claim_approved", venue_id=venue.id, venue_name=venue.name)
        for other in db.scalars(select(VenueClaim).where(VenueClaim.venue_id == venue.id, VenueClaim.status == "pending", VenueClaim.id != claim.id)):
            other.status, other.reject_reason = "rejected", "Владелец уже подтверждён"
            notify(db, other.user_id, "claim_rejected", venue_id=venue.id, reason=other.reject_reason)
    else:
        claim.status, claim.reject_reason = "rejected", body.reason
        notify(db, claim.user_id, "claim_rejected", venue_id=venue.id, reason=body.reason)
    _audit(db, admin, f"claim_{claim.status}", f"claim:{claim_id}", venue_id=venue.id, reason=body.reason)
    db.commit()
    return {"id": claim_id, "status": claim.status}


def _moderate_payout(db: Session, admin: User, payout_id: int, body: ModerationIn) -> dict:
    payout = db.scalar(select(Payout).where(Payout.id == payout_id).with_for_update())
    if payout is None:
        raise HTTPException(404, "Элемент не найден")
    if payout.status != "processing":
        raise HTTPException(409, "Уже обработано")
    payout.status = "paid" if body.action == "publish" else "rejected"  # отклонённая сумма возвращается на баланс сама
    payout.reject_reason = "" if payout.status == "paid" else body.reason
    payout.processed_at = utcnow()
    notify(db, payout.user_id, f"payout_{payout.status}", payout_id=payout.id, amount_cents=payout.amount_cents, reason=payout.reject_reason)
    _audit(db, admin, f"payout_{payout.status}", f"payout:{payout_id}", amount_cents=payout.amount_cents)
    db.commit()
    return {"id": payout_id, "status": payout.status}


@router.post("/visits", response_model=VisitOut, status_code=201)
def assign_visit(body: VisitIn, db: Session = Depends(get_db), admin: User = Depends(admin_user)):
    target = db.get(TrainerProfile, body.target_id) if body.target_type == "trainer" else db.get(Venue, body.target_id)
    if target is None:
        raise HTTPException(404, "Объект проверки не найден")
    visit = VerificationVisit(**body.model_dump())
    db.add(visit)
    _audit(db, admin, "visit_assigned", f"{body.target_type}:{body.target_id}", courier=body.courier_partner)
    db.commit()
    return visit


@router.post("/visits/{visit_id}/result", response_model=VisitOut)
def visit_result(visit_id: int, body: VisitResultIn, db: Session = Depends(get_db), admin: User = Depends(admin_user)):
    visit = db.get(VerificationVisit, visit_id)
    if visit is None or visit.status != "assigned":
        raise HTTPException(404, "Визит не найден или уже закрыт")
    target = db.get(TrainerProfile, visit.target_id) if visit.target_type == "trainer" else db.get(Venue, visit.target_id)
    visit.status, visit.done_at = body.result, utcnow()
    owner = visit.target_id if visit.target_type == "trainer" else target.submitted_by
    if body.result == "done":
        target.verified_personally = True
        notify(db, owner, "verified_personally", target_type=visit.target_type)
    else:
        target.verified_personally = False
        target.moderation_status = "rejected"
        notify(db, owner, "verification_rejected", target_type=visit.target_type)
    _audit(db, admin, "visit_result", f"visit:{visit_id}", result=body.result)
    db.commit()
    return visit


@router.post("/maintenance/run")
def run_maintenance(db: Session = Depends(get_db)):
    """Ручной запуск того, что обычно делает воркер (app.jobs): просрочка, проведённые занятия, рассылка."""
    result = {"expired": expire_stale(db), "done": mark_done(db)}
    db.commit()
    result.update(deliver_pending(db))
    db.commit()
    return result
