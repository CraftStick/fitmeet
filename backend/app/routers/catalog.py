"""Профиль пользователя, тренеры, площадки, доступность."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, case, delete, func, or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..geo import box, haversine_km
from ..config import settings
from .. import osm
from ..models import Availability, PushSubscription, Review, TrainerProfile, User, Venue, VenueClaim, VenueReview
from ..schemas import ReviewOut, VenueReviewIn, ClaimIn, MeOut, MePatch, PushSubscriptionIn, RoleIn, SlotIn, SlotOut, TrainerIn, TrainerOut, VenueIn, VenueOut
from ..security import current_user

router = APIRouter(tags=["catalog"])


# ---------- me ----------
@router.get("/me", response_model=MeOut)
def get_me(user: User = Depends(current_user)):
    return user


@router.patch("/me", response_model=MeOut)
def patch_me(body: MePatch, db: Session = Depends(get_db), user: User = Depends(current_user)):
    data = body.model_dump(exclude_unset=True)
    if "name" in data and data["name"] != user.name:
        # Смена имени у тренера требует повторной проверки документов.
        profile = db.get(TrainerProfile, user.id)
        if profile is not None and user.name:
            profile.moderation_status = "pending"
            profile.verified_personally = False
    for key, value in data.items():
        setattr(user, key, value)
    db.commit()
    return user


@router.post("/me/roles", response_model=MeOut)
def add_role(body: RoleIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    if body.role not in user.roles:
        user.roles = [*user.roles, body.role]
        db.commit()
    return user


# ---------- trainers ----------
def _with_ratings(db: Session, items: list, model=Review, key=Review.trainer_id) -> list:
    """Средняя оценка и число опубликованных отзывов, одним запросом на весь список."""
    q = select(key, func.avg(model.stars), func.count()).where(key.in_([i.id for i in items]), model.moderation_status == "published").group_by(key)
    found = {i: (round(float(avg), 1), n) for i, avg, n in db.execute(q)}
    for t in items:
        t.rating, t.reviews_count = found.get(t.id, (None, 0))
    return items


def _trainer_out(profile: TrainerProfile, user: User, lat: float | None, lon: float | None) -> TrainerOut:
    dist = None
    if lat is not None and lon is not None and profile.base_lat is not None:
        dist = round(haversine_km(lat, lon, profile.base_lat, profile.base_lon), 1)
    return TrainerOut(
        id=user.id, name=user.name, sports=profile.sports, price_cents=profile.price_cents, currency=profile.currency,
        radius_km=profile.radius_km, bio=profile.bio, experience_years=profile.experience_years, experience_months=profile.experience_months or 0,
        verified_personally=profile.verified_personally, moderation_status=profile.moderation_status,
        places=profile.places or ["indoor", "outdoor"], client_gender=profile.client_gender or "any", levels=profile.levels or ["beginner", "intermediate", "advanced"], distance_km=dist, avatar_v=user.avatar_v or 0,
    )


@router.get("/trainers", response_model=list[TrainerOut])
def list_trainers(
    sport: str | None = None,
    lat: float | None = Query(default=None, ge=-90, le=90),
    lon: float | None = Query(default=None, ge=-180, le=180),
    radius_km: float = Query(default=10, gt=0, le=25),
    max_price_cents: int | None = None,
    verified: bool | None = None,
    place: str | None = Query(default=None, pattern="^(indoor|outdoor)$"),  # где тренер готов заниматься
    level: str | None = Query(default=None, pattern="^(beginner|intermediate|advanced)$"),  # с кем: с нуля, продолжающие, опытные
    for_gender: str | None = Query(default=None, pattern="^(female|male)$"),  # скрыть тренеров, которые не занимаются с этим полом
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    q = select(TrainerProfile, User).join(User, User.id == TrainerProfile.user_id).where(TrainerProfile.moderation_status == "published", TrainerProfile.verified_personally.is_(True))
    if max_price_cents is not None:
        q = q.where(TrainerProfile.price_cents <= max_price_cents)
    if lat is not None and lon is not None:
        la0, la1, lo0, lo1 = box(lat, lon, radius_km)
        q = q.where(TrainerProfile.base_lat.between(la0, la1), TrainerProfile.base_lon.between(lo0, lo1))
    rows = [
        (p, u) for p, u in db.execute(q)
        if (sport is None or sport in (p.sports or []))
        and (place is None or place in (p.places or []))
        and (level is None or level in (p.levels or []))
        and (for_gender is None or p.client_gender in ("any", for_gender))
    ]
    out = [_trainer_out(p, u, lat, lon) for p, u in rows]
    if lat is not None and lon is not None:
        out = [t for t in out if t.distance_km is not None and t.distance_km <= radius_km]
        out.sort(key=lambda t: t.distance_km)
    else:
        out.sort(key=lambda t: (not t.verified_personally, t.price_cents))
    return _with_ratings(db, out[offset : offset + limit])


@router.get("/trainers/{trainer_id}", response_model=TrainerOut)
def get_trainer(trainer_id: int, db: Session = Depends(get_db)):
    profile = db.get(TrainerProfile, trainer_id)
    if profile is None or profile.moderation_status != "published" or not profile.verified_personally:
        raise HTTPException(404, "Тренер не найден")
    return _with_ratings(db, [_trainer_out(profile, db.get(User, trainer_id), None, None)])[0]


@router.put("/trainer-profile", response_model=TrainerOut)
def put_trainer_profile(body: TrainerIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    if not user.name:
        raise HTTPException(422, "Сначала укажите имя в профиле")
    profile = db.get(TrainerProfile, user.id)
    if profile is None:
        profile = TrainerProfile(user_id=user.id)
        db.add(profile)
        if "trainer" not in user.roles:
            user.roles = [*user.roles, "trainer"]
    if set(profile.sports or []) != set(body.sports):
        profile.moderation_status = "pending"
        profile.verified_personally = False
    for key, value in body.model_dump().items():
        if key == "tz" and value is None:
            continue
        setattr(profile, key, value)
    profile.experience_years = body.experience_months // 12
    db.commit()
    return _trainer_out(profile, user, None, None)


@router.get("/trainer-profile", response_model=TrainerOut)
def get_my_trainer_profile(db: Session = Depends(get_db), user: User = Depends(current_user)):
    profile = db.get(TrainerProfile, user.id)
    if profile is None:
        raise HTTPException(404, "Профиль тренера ещё не создан")
    return _trainer_out(profile, user, None, None)


# ---------- venues ----------
def _rated_venues(db: Session, items: list[VenueOut]) -> list[VenueOut]:
    return _with_ratings(db, items, VenueReview, VenueReview.venue_id)


def _venue_out(v: Venue, lat: float | None, lon: float | None) -> VenueOut:
    out = VenueOut.model_validate(v)
    out.has_owner = v.owner_id is not None
    if lat is not None and lon is not None:
        out.distance_km = round(haversine_km(lat, lon, v.lat, v.lon), 1)
    return out


@router.get("/venues", response_model=list[VenueOut])
def list_venues(
    type: str | None = None,
    sport: str | None = None,
    lat: float | None = Query(default=None, ge=-90, le=90),
    lon: float | None = Query(default=None, ge=-180, le=180),
    radius_km: float = Query(default=10, gt=0, le=25),
    free: bool | None = None,  # true: только бесплатные, false: только платные
    indoor: bool | None = None,  # true: в зале/помещении, false: на улице
    limit: int = Query(default=30, ge=1, le=300),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    q = select(Venue).where(Venue.moderation_status == "published")
    if type:
        q = q.where(Venue.type == type)
    if free is not None:
        is_free = or_(Venue.type == "free_outdoor", and_(Venue.price_cents == 0, Venue.price_known.is_(True)))
        q = q.where(is_free if free else ~is_free)  # платные = всё остальное, в том числе с ещё не указанной ценой
    if indoor is not None:
        q = q.where(Venue.indoor.is_(indoor))
    if lat is not None and lon is not None:
        la0, la1, lo0, lo1 = box(lat, lon, radius_km)
        q = q.where(Venue.lat.between(la0, la1), Venue.lon.between(lo0, lo1))
    out = [_venue_out(v, lat, lon) for v in db.scalars(q) if sport is None or sport in (v.sports or [])]
    if lat is not None and lon is not None:
        out = [v for v in out if v.distance_km <= radius_km]
        # Сначала площадки, куда можно записаться (есть владелец или бесплатная уличная), потом остальные из OSM; внутри групп по расстоянию
        out.sort(key=lambda v: (v.source == "osm" and not v.has_owner and v.type != "free_outdoor", v.distance_km))
    return _rated_venues(db, out[offset : offset + limit])


@router.get("/me/venues", response_model=list[VenueOut])
def my_venues(
    q: str | None = None,
    limit: int = Query(default=50, ge=1, le=300),
    offset: int = Query(default=0, ge=0),
    sort: str = Query(default="id", pattern="^(id|reviews)$"),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Площадки, которые добавил или которыми владеет пользователь, в том числе ещё на модерации."""
    stmt = select(Venue).where((Venue.owner_id == user.id) | (Venue.submitted_by == user.id))
    term = (q or "").strip()
    if term:
        stmt = stmt.where(or_(Venue.name.ilike(f"%{term}%"), Venue.address.ilike(f"%{term}%")))
    if sort == "reviews":
        reviews = select(func.count(VenueReview.id)).where(
            VenueReview.venue_id == Venue.id, VenueReview.moderation_status == "published",
        ).scalar_subquery()
        stmt = stmt.order_by(reviews.desc(), Venue.id)
    else:
        # Свои добавленные площадки — выше импортированных из OSM, новые — первыми.
        stmt = stmt.order_by(case((Venue.source == "osm", 1), else_=0), Venue.id.desc())
    rows = db.scalars(stmt.offset(offset).limit(limit))
    return _rated_venues(db, [_venue_out(v, None, None) for v in rows])


@router.get("/me/venues/{venue_id}", response_model=VenueOut)
def my_venue(venue_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    """Своя площадка по id, включая ещё не опубликованную."""
    v = db.scalar(select(Venue).where(Venue.id == venue_id, (Venue.owner_id == user.id) | (Venue.submitted_by == user.id)))
    if v is None:
        raise HTTPException(404, "Площадка не найдена")
    return _rated_venues(db, [_venue_out(v, None, None)])[0]


@router.post("/venues/osm/sync")
def sync_osm(
    lat: float = Query(ge=-90, le=90),
    lon: float = Query(ge=-180, le=180),
    radius_km: float = Query(default=10, gt=0, le=25),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Подгрузить залы и площадки из OpenStreetMap для района (один раз в 30 дней на квадрат карты)."""
    try:
        return osm.sync_area(db, lat, lon, radius_km)
    except osm.OsmError:
        raise HTTPException(503, "Не удалось загрузить площадки из OpenStreetMap. Попробуйте позже")


def _claimable(v: Venue | None) -> Venue:
    if v is None or v.moderation_status != "published":
        raise HTTPException(404, "Площадка не найдена")
    if v.owner_id is not None or v.source != "osm" or v.type == "free_outdoor":
        raise HTTPException(409, "У этой площадки нельзя запросить владельца")
    return v


@router.get("/venues/{venue_id}/claim")
def my_claim(venue_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    c = db.scalar(select(VenueClaim).where(VenueClaim.venue_id == venue_id, VenueClaim.user_id == user.id).order_by(VenueClaim.id.desc()))
    return {"status": c.status if c else None, "reject_reason": c.reject_reason if c else ""}


@router.post("/venues/{venue_id}/claim", status_code=201)
def claim_venue(venue_id: int, body: ClaimIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    """«Это моя площадка»: заявка владельца, которую подтверждает модератор."""
    _claimable(db.get(Venue, venue_id))
    if db.scalar(select(VenueClaim.id).where(VenueClaim.venue_id == venue_id, VenueClaim.user_id == user.id, VenueClaim.status == "pending")):
        raise HTTPException(409, "Заявка уже отправлена")
    db.add(VenueClaim(venue_id=venue_id, user_id=user.id, note=body.note.strip()))
    db.commit()
    return {"status": "pending"}


@router.get("/venues/{venue_id}", response_model=VenueOut)
def get_venue(venue_id: int, db: Session = Depends(get_db)):
    v = db.get(Venue, venue_id)
    if v is None or v.moderation_status != "published":
        raise HTTPException(404, "Площадка не найдена")
    return _rated_venues(db, [_venue_out(v, None, None)])[0]


def _published_venue(db: Session, venue_id: int) -> Venue:
    v = db.get(Venue, venue_id)
    if v is None or v.moderation_status != "published":
        raise HTTPException(404, "Площадка не найдена")
    return v


@router.get("/venues/{venue_id}/reviews", response_model=list[ReviewOut])
def venue_reviews(venue_id: int, db: Session = Depends(get_db)):
    _published_venue(db, venue_id)
    q = select(VenueReview).where(VenueReview.venue_id == venue_id, VenueReview.moderation_status == "published").order_by(VenueReview.created_at.desc()).limit(50)
    return db.scalars(q).all()


@router.get("/venues/{venue_id}/reviews/mine")
def my_venue_review(venue_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    """Можно ли ещё оставить отзыв и в каком состоянии уже оставленный."""
    v = _published_venue(db, venue_id)
    status = db.scalar(select(VenueReview.moderation_status).where(VenueReview.venue_id == venue_id, VenueReview.author_id == user.id))
    return {"status": status, "can_review": status is None and v.owner_id != user.id, "own": v.owner_id == user.id}


@router.post("/venues/{venue_id}/reviews", response_model=ReviewOut, status_code=201)
def post_venue_review(venue_id: int, body: VenueReviewIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    v = _published_venue(db, venue_id)
    if v.owner_id == user.id:
        raise HTTPException(403, "Нельзя оценить свою площадку")
    if db.scalar(select(VenueReview.id).where(VenueReview.venue_id == venue_id, VenueReview.author_id == user.id)):
        raise HTTPException(409, {"code": "already_reviewed", "message": "Отзыв уже оставлен"})
    review = VenueReview(venue_id=venue_id, author_id=user.id, stars=body.stars, tags=body.tags, text=body.text)
    db.add(review)
    db.commit()
    return review


@router.post("/venues", response_model=VenueOut, status_code=201)
def create_venue(body: VenueIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    """Любой пользователь может предложить площадку. Публикуется только после модерации."""
    owner_id = None
    if body.type != "free_outdoor":
        owner_id = user.id
        if "venue" not in user.roles:
            user.roles = [*user.roles, "venue"]
    elif body.price_cents != 0:
        raise HTTPException(422, "Бесплатная уличная площадка не может иметь цену")
    venue = Venue(owner_id=owner_id, submitted_by=user.id, **body.model_dump())
    db.add(venue)
    db.commit()
    return _venue_out(venue, None, None)


@router.patch("/venues/{venue_id}", response_model=VenueOut)
def update_venue(venue_id: int, body: VenueIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    v = db.get(Venue, venue_id)
    # бесплатную уличную площадку ведёт тот, кто её предложил: владельца у неё нет
    if v is None or not (v.owner_id == user.id or (v.owner_id is None and v.submitted_by == user.id)):
        raise HTTPException(404, "Площадка не найдена")
    if (v.address, v.lat, v.lon) != (body.address, body.lat, body.lon):
        v.moderation_status = "pending"
        v.verified_personally = False
        v.reject_reason = ""
    for key, value in body.model_dump().items():
        if key != "type":
            setattr(v, key, value)
    v.price_known = True  # владелец сам указал цену
    db.commit()
    return _venue_out(v, None, None)


# ---------- availability ----------
def _owner_check(db: Session, user: User, owner_type: str, owner_id: int) -> None:
    if owner_type == "trainer":
        ok = owner_id == user.id and db.get(TrainerProfile, user.id) is not None
    else:
        v = db.get(Venue, owner_id)
        ok = v is not None and v.owner_id == user.id
    if not ok:
        raise HTTPException(403, "Это расписание вам недоступно")


@router.get("/availability", response_model=list[SlotOut])
def get_availability(owner_type: str = Query(pattern="^(trainer|venue)$"), owner_id: int = Query(), db: Session = Depends(get_db)):
    return db.scalars(select(Availability).where(Availability.owner_type == owner_type, Availability.owner_id == owner_id).order_by(Availability.weekday, Availability.start_min)).all()


@router.put("/availability", response_model=list[SlotOut])
def put_availability(
    slots: list[SlotIn],
    owner_type: str = Query(pattern="^(trainer|venue)$"),
    owner_id: int = Query(),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    _owner_check(db, user, owner_type, owner_id)
    for s in slots:
        if s.end_min <= s.start_min:
            raise HTTPException(422, "Конец слота должен быть позже начала")
    db.execute(delete(Availability).where(Availability.owner_type == owner_type, Availability.owner_id == owner_id))
    db.add_all(Availability(owner_type=owner_type, owner_id=owner_id, **s.model_dump()) for s in slots)
    db.commit()
    return get_availability(owner_type, owner_id, db)


# ---------- публичные настройки для фронтенда ----------
@router.get("/config")
def public_config():
    return {"demo": settings.demo_mode, "rates": {"EUR": 1.0, "USD": settings.fx_usd, "RUB": settings.fx_rub}}


# ---------- web push ----------
@router.get("/push/public-key")
def push_public_key():
    """Публичный VAPID-ключ для pushManager.subscribe() во фронтенде."""
    return {"public_key": settings.vapid_public_key}


@router.post("/me/push-subscription", status_code=201)
def subscribe_push(body: PushSubscriptionIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == body.endpoint))
    if sub is None:
        sub = PushSubscription(endpoint=body.endpoint, user_id=user.id, p256dh=body.keys.p256dh, auth=body.keys.auth)
        db.add(sub)
    else:  # тот же браузер вошёл под другим пользователем или ключи обновились
        sub.user_id, sub.p256dh, sub.auth = user.id, body.keys.p256dh, body.keys.auth
    db.commit()
    return {"ok": True}


@router.delete("/me/push-subscription")
def unsubscribe_push(endpoint: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == endpoint, PushSubscription.user_id == user.id))
    if sub is not None:
        db.delete(sub)
        db.commit()
    return {"ok": True}
