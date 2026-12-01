"""Админ-панель: модерация, очная проверка, служебные задачи."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import AuditLog, Review, TrainerProfile, User, VerificationVisit, Venue, utcnow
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
    raise HTTPException(404, "Неизвестная очередь")


@router.post("/moderation/{kind}/{item_id}")
def moderate(kind: str, item_id: int, body: ModerationIn, db: Session = Depends(get_db), admin: User = Depends(admin_user)):
    if body.action == "reject" and not body.reason.strip():
        raise HTTPException(422, "Укажите причину отказа")
    status = "published" if body.action == "publish" else "rejected"
    if kind == "venues":
        item = db.get(Venue, item_id)
        author = item.submitted_by if item else None
        if item:
            item.reject_reason = body.reason if status == "rejected" else ""
    elif kind == "trainers":
        item = db.get(TrainerProfile, item_id)
        author = item_id
    elif kind == "reviews":
        item = db.get(Review, item_id)
        author = item.author_id if item else None
        if item:
            item.reject_reason = body.reason if status == "rejected" else ""
    else:
        raise HTTPException(404, "Неизвестный тип")
    if item is None:
        raise HTTPException(404, "Элемент не найден")
    if item.moderation_status != "pending":
        raise HTTPException(409, "Уже обработано")
    item.moderation_status = status
    notify(db, author, f"moderation_{status}", kind=kind, item_id=item_id, reason=body.reason)
    _audit(db, admin, f"moderation_{status}", f"{kind}:{item_id}", reason=body.reason)
    db.commit()
    return {"id": item_id, "status": status}


@router.get("/visits", response_model=list[VisitOut])
def list_visits(status: str = "assigned", db: Session = Depends(get_db)):
    return db.scalars(select(VerificationVisit).where(VerificationVisit.status == status).order_by(VerificationVisit.id)).all()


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
