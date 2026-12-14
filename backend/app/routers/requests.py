"""Заявки на занятия, расписание, отзывы, уведомления."""
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select, update
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Notification, Participation, Review, SessionInstance, SessionRequest, TrainerProfile, User, Venue, utcnow
from ..schemas import (
    DecisionIn,
    InstanceOut,
    NotificationOut,
    ParticipationOut,
    ReadIn,
    RequestIn,
    RequestOut,
    ReviewIn,
    ReviewOut,
    ScheduleItem,
    to_utc_naive,
)
from ..security import current_user
from ..workflow import WorkflowError, cancel_instance, cancel_request, create_request, decide, free_starts, notify, party_of

router = APIRouter(tags=["requests"])


def _wf(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except WorkflowError as e:
        raise HTTPException(e.status, {"code": e.code, "message": e.message})


def _reviewed(db: Session, instance_ids: list[int]) -> set[int]:
    return set(db.scalars(select(Review.instance_id).where(Review.instance_id.in_(instance_ids))))


def _out(db: Session, req: SessionRequest) -> RequestOut:
    out = RequestOut.model_validate(req)
    out.athlete_name = getattr(db.get(User, req.athlete_id), "name", "")
    out.trainer_name = getattr(db.get(User, req.trainer_id), "name", "")
    out.venue_name = db.get(Venue, req.venue_id).name if req.venue_id else ""
    out.participations = [ParticipationOut.model_validate(p) for p in db.scalars(select(Participation).where(Participation.request_id == req.id))]
    out.instances = [InstanceOut.model_validate(i) for i in db.scalars(select(SessionInstance).where(SessionInstance.request_id == req.id).order_by(SessionInstance.starts_at))]
    reviewed = _reviewed(db, [i.id for i in out.instances])
    for i in out.instances:
        i.reviewed = i.id in reviewed
    return out


def _load(db: Session, req_id: int, user: User, lock: bool = False) -> SessionRequest:
    q = select(SessionRequest).where(SessionRequest.id == req_id)
    if lock:
        q = q.with_for_update()  # два согласия одновременно не должны создать противоречивый статус
    req = db.scalar(q)
    venue = db.get(Venue, req.venue_id) if req and req.venue_id else None
    if req is None or party_of(req, venue, user) is None:
        raise HTTPException(404, "Заявка не найдена")
    return req


@router.get("/trainers/{trainer_id}/slots")
def trainer_slots(
    trainer_id: int,
    from_: datetime = Query(alias="from"),
    to: datetime = Query(),
    duration_min: int = Query(default=60, ge=15, le=240),
    weeks: int = Query(default=1, ge=1, le=26),
    venue_id: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Свободное время тренера (с учётом площадки и серии) для кнопок на экране записи. Не больше суток за запрос."""
    profile = db.get(TrainerProfile, trainer_id)
    if profile is None or profile.moderation_status != "published" or not profile.verified_personally:
        raise HTTPException(404, "Тренер не найден")
    venue = None
    if venue_id is not None:
        venue = db.get(Venue, venue_id)
        if venue is None or venue.moderation_status != "published":
            raise HTTPException(404, "Площадка не найдена")
    lo, hi = to_utc_naive(from_), to_utc_naive(to)
    if not timedelta(0) < hi - lo <= timedelta(hours=26):
        raise HTTPException(422, "Укажите промежуток не длиннее суток")
    return [t.isoformat() + "Z" for t in free_starts(db, trainer_id, venue, lo, hi, duration_min, weeks, user.id)]


@router.post("/requests", response_model=RequestOut, status_code=201)
def post_request(body: RequestIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    req = _wf(create_request, db, user, body.trainer_id, body.venue_id, body.sport, to_utc_naive(body.start_at), body.duration_min, body.weeks, body.level)
    db.commit()
    return _out(db, req)


@router.get("/requests", response_model=list[RequestOut])
def list_requests(
    role: str | None = Query(default=None, pattern="^(athlete|trainer|venue)$"),
    status: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    my_venues = select(Venue.id).where(Venue.owner_id == user.id)
    conds = {"athlete": SessionRequest.athlete_id == user.id, "trainer": SessionRequest.trainer_id == user.id, "venue": SessionRequest.venue_id.in_(my_venues)}
    cond = conds[role] if role else or_(*conds.values())
    q = select(SessionRequest).where(cond).order_by(SessionRequest.created_at.desc())
    if status:
        q = q.where(SessionRequest.status == status)
    return [_out(db, r) for r in db.scalars(q).all()]


@router.get("/requests/{req_id}", response_model=RequestOut)
def get_request(req_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    return _out(db, _load(db, req_id, user))


@router.post("/requests/{req_id}/decision", response_model=RequestOut)
def post_decision(req_id: int, body: DecisionIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    if db.get_bind().dialect.name == "sqlite":
        # SQLite не поддерживает FOR UPDATE. Берём блокировку записи до чтения статуса.
        db.execute(update(SessionRequest).where(SessionRequest.id == req_id).values(status=SessionRequest.status))
    req = _load(db, req_id, user, lock=True)
    proposed = to_utc_naive(body.proposed_start_at) if body.proposed_start_at else None
    _wf(decide, db, req, user, body.decision, proposed, body.comment)
    db.commit()
    return _out(db, req)


@router.post("/requests/{req_id}/cancel", response_model=RequestOut)
def post_cancel(req_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    req = _load(db, req_id, user, lock=True)
    _wf(cancel_request, db, req, user)
    db.commit()
    return _out(db, req)


@router.post("/sessions/{instance_id}/cancel", response_model=InstanceOut)
def post_cancel_instance(instance_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    inst = db.scalar(select(SessionInstance).where(SessionInstance.id == instance_id).with_for_update())
    if inst is None:
        raise HTTPException(404, "Занятие не найдено")
    _wf(cancel_instance, db, inst, user)
    db.commit()
    return inst


@router.get("/schedule", response_model=list[ScheduleItem])
def schedule(
    from_: datetime | None = Query(default=None, alias="from"),
    to: datetime | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    lo = to_utc_naive(from_) if from_ else utcnow() - timedelta(days=30)
    hi = to_utc_naive(to) if to else utcnow() + timedelta(days=120)
    my_venues = select(Venue.id).where(Venue.owner_id == user.id)
    rows = db.execute(
        select(SessionInstance, SessionRequest)
        .join(SessionRequest, SessionRequest.id == SessionInstance.request_id)
        .where(or_(SessionRequest.athlete_id == user.id, SessionRequest.trainer_id == user.id, SessionRequest.venue_id.in_(my_venues)))
        .where(SessionInstance.starts_at >= lo, SessionInstance.starts_at <= hi)
        .order_by(SessionInstance.starts_at)
    ).all()
    reviewed = _reviewed(db, [inst.id for inst, _ in rows])
    items = []
    for inst, req in rows:
        venue = db.get(Venue, req.venue_id) if req.venue_id else None
        items.append(ScheduleItem(
            reviewed=inst.id in reviewed, instance_id=inst.id, request_id=req.id, starts_at=inst.starts_at, duration_min=req.duration_min, status=inst.status,
            sport=req.sport, trainer_id=req.trainer_id, venue_id=req.venue_id, my_party=party_of(req, venue, user),
            athlete_name=getattr(db.get(User, req.athlete_id), "name", ""), trainer_name=getattr(db.get(User, req.trainer_id), "name", ""), venue_name=venue.name if venue else "",
        ))
    return items


# ---------- reviews ----------
@router.post("/reviews", response_model=ReviewOut, status_code=201)
def post_review(body: ReviewIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    inst = db.get(SessionInstance, body.instance_id)
    req = db.get(SessionRequest, inst.request_id) if inst else None
    if req is None or req.athlete_id != user.id:
        raise HTTPException(404, "Занятие не найдено")
    if inst.status != "done":
        raise HTTPException(409, {"code": "not_done", "message": "Отзыв можно оставить после проведённого занятия"})
    if db.scalar(select(Review.id).where(Review.instance_id == inst.id)):
        raise HTTPException(409, {"code": "already_reviewed", "message": "Отзыв уже оставлен"})
    review = Review(instance_id=inst.id, author_id=user.id, trainer_id=req.trainer_id, venue_id=req.venue_id, stars=body.stars, tags=body.tags, text=body.text)
    db.add(review)
    db.commit()
    return review


@router.get("/trainers/{trainer_id}/reviews", response_model=list[ReviewOut])
def trainer_reviews(trainer_id: int, db: Session = Depends(get_db)):
    q = select(Review).where(Review.trainer_id == trainer_id, Review.moderation_status == "published").order_by(Review.created_at.desc()).limit(50)
    return db.scalars(q).all()


# ---------- notifications ----------
@router.get("/notifications", response_model=list[NotificationOut])
def notifications(unread: bool = False, db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = select(Notification).where(Notification.user_id == user.id).order_by(Notification.id.desc()).limit(100)
    if unread:
        q = q.where(Notification.read_at.is_(None))
    return db.scalars(q).all()


@router.post("/notifications/read")
def read_notifications(body: ReadIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = select(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None))
    if body.ids is not None:
        q = q.where(Notification.id.in_(body.ids))
    rows = db.scalars(q).all()
    for n in rows:
        n.read_at = utcnow()
    db.commit()
    return {"read": len(rows)}


@router.get("/session-options")
def session_options(
    start: datetime, end: datetime, lat: float = Query(ge=-90, le=90),
    lon: float = Query(ge=-180, le=180), radius: float = Query(gt=0, le=25),
    budget: int = Query(ge=0), sport: str | None = None,
    db: Session = Depends(get_db), user: User = Depends(current_user),
):
    """Часовые занятия. Альтернатива меняет только бюджет или только расстояние."""
    from ..geo import box, haversine_km

    start, end = to_utc_naive(start), to_utc_naive(end)
    if not timedelta(hours=1) <= end - start <= timedelta(days=1):
        raise HTTPException(422, "Допустимый интервал — от часа до суток")
    la0, la1, lo0, lo1 = box(lat, lon, 25)
    venues = db.scalars(select(Venue).where(
        Venue.lat.between(la0, la1), Venue.lon.between(lo0, lo1),
        Venue.moderation_status == "published", Venue.price_known.is_(True),
        Venue.currency == "EUR", or_(Venue.owner_id.is_not(None), Venue.type == "free_outdoor"),
    )).all()
    trainers = db.execute(select(TrainerProfile, User.name).join(User).where(
        TrainerProfile.moderation_status == "published", TrainerProfile.verified_personally.is_(True),
        TrainerProfile.currency == "EUR", TrainerProfile.user_id != user.id,
    )).all()
    candidates = []
    for trainer, name in trainers:
        if trainer.base_lat is None or trainer.base_lon is None or trainer.client_gender not in ("any", user.gender):
            continue
        if user.level not in trainer.levels and (user.level or len(set(trainer.levels)) < 3):
            continue
        for venue in venues:
            sports = [s for s in trainer.sports if s in venue.sports and (not sport or s == sport)]
            if not sports or ("indoor" if venue.indoor else "outdoor") not in trainer.places:
                continue
            if haversine_km(trainer.base_lat, trainer.base_lon, venue.lat, venue.lon) > trainer.radius_km:
                continue
            distance = haversine_km(lat, lon, venue.lat, venue.lon)
            total = trainer.price_cents + venue.price_cents
            if distance > 25 or (distance > radius and total > budget):
                continue
            reason = "radius" if distance > radius else "budget" if total > budget else ""
            candidates.append((reason, total, distance, trainer, name, venue, sports[0]))
    candidates.sort(key=lambda c: (c[0], c[2] if c[0] == "radius" else c[1], c[2], c[3].user_id, c[5].id))
    results, alternatives = [], []
    alt_reason = None
    for reason, total, distance, trainer, name, venue, kind in candidates:
        if reason and results:
            break
        slots = free_starts(db, trainer.user_id, venue, start, end - timedelta(hours=1) + timedelta(seconds=1), 60, 1, user.id)
        if not slots:
            continue
        # Если подходящих нет, меняем ровно одно условие: показываем варианты только одного типа.
        if reason:
            if alt_reason is None:
                alt_reason = reason
            elif reason != alt_reason:
                continue
        row = dict(trainer_id=trainer.user_id, trainer=name, venue_id=venue.id, venue=venue.name,
                   sport=kind, starts_at=slots[0].isoformat() + "Z", distance=distance,
                   total=total, trainer_price=trainer.price_cents, venue_price=venue.price_cents, reason=reason)
        (alternatives if reason else results).append(row)
        if len(results) == 3 or len(alternatives) == 3:
            break
    return results or alternatives
