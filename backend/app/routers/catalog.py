"""Профиль пользователя, тренеры, площадки, доступность."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..geo import box, haversine_km
from ..config import settings
from ..models import Availability, PushSubscription, TrainerProfile, User, Venue
from ..schemas import MeOut, MePatch, PushSubscriptionIn, RoleIn, SlotIn, SlotOut, TrainerIn, TrainerOut, VenueIn, VenueOut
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
def _trainer_out(profile: TrainerProfile, user: User, lat: float | None, lon: float | None) -> TrainerOut:
    dist = None
    if lat is not None and lon is not None and profile.base_lat is not None:
        dist = round(haversine_km(lat, lon, profile.base_lat, profile.base_lon), 1)
    return TrainerOut(
        id=user.id, name=user.name, sports=profile.sports, price_cents=profile.price_cents, currency=profile.currency,
        radius_km=profile.radius_km, bio=profile.bio, experience_years=profile.experience_years,
        verified_personally=profile.verified_personally, moderation_status=profile.moderation_status, distance_km=dist,
    )


@router.get("/trainers", response_model=list[TrainerOut])
def list_trainers(
    sport: str | None = None,
    lat: float | None = Query(default=None, ge=-90, le=90),
    lon: float | None = Query(default=None, ge=-180, le=180),
    radius_km: float = Query(default=10, gt=0, le=200),
    max_price_cents: int | None = None,
    verified: bool | None = None,
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    q = select(TrainerProfile, User).join(User, User.id == TrainerProfile.user_id).where(TrainerProfile.moderation_status == "published")
    if max_price_cents is not None:
        q = q.where(TrainerProfile.price_cents <= max_price_cents)
    if verified:
        q = q.where(TrainerProfile.verified_personally.is_(True))
    if lat is not None and lon is not None:
        la0, la1, lo0, lo1 = box(lat, lon, radius_km)
        q = q.where(TrainerProfile.base_lat.between(la0, la1), TrainerProfile.base_lon.between(lo0, lo1))
    rows = [(p, u) for p, u in db.execute(q) if sport is None or sport in (p.sports or [])]
    out = [_trainer_out(p, u, lat, lon) for p, u in rows]
    if lat is not None and lon is not None:
        out = [t for t in out if t.distance_km is not None and t.distance_km <= radius_km]
        out.sort(key=lambda t: t.distance_km)
    else:
        out.sort(key=lambda t: (not t.verified_personally, t.price_cents))
    return out[offset : offset + limit]


@router.get("/trainers/{trainer_id}", response_model=TrainerOut)
def get_trainer(trainer_id: int, db: Session = Depends(get_db)):
    profile = db.get(TrainerProfile, trainer_id)
    if profile is None or profile.moderation_status != "published":
        raise HTTPException(404, "Тренер не найден")
    return _trainer_out(profile, db.get(User, trainer_id), None, None)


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
    for key, value in body.model_dump().items():
        setattr(profile, key, value)
    db.commit()
    return _trainer_out(profile, user, None, None)


@router.get("/trainer-profile", response_model=TrainerOut)
def get_my_trainer_profile(db: Session = Depends(get_db), user: User = Depends(current_user)):
    profile = db.get(TrainerProfile, user.id)
    if profile is None:
        raise HTTPException(404, "Профиль тренера ещё не создан")
    return _trainer_out(profile, user, None, None)


# ---------- venues ----------
def _venue_out(v: Venue, lat: float | None, lon: float | None) -> VenueOut:
    out = VenueOut.model_validate(v)
    if lat is not None and lon is not None:
        out.distance_km = round(haversine_km(lat, lon, v.lat, v.lon), 1)
    return out


@router.get("/venues", response_model=list[VenueOut])
def list_venues(
    type: str | None = None,
    sport: str | None = None,
    lat: float | None = Query(default=None, ge=-90, le=90),
    lon: float | None = Query(default=None, ge=-180, le=180),
    radius_km: float = Query(default=10, gt=0, le=200),
    free: bool | None = None,  # true: только бесплатные, false: только платные
    indoor: bool | None = None,  # true: в зале/помещении, false: на улице
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    q = select(Venue).where(Venue.moderation_status == "published")
    if type:
        q = q.where(Venue.type == type)
    if free is not None:
        q = q.where(Venue.price_cents == 0 if free else Venue.price_cents > 0)
    if indoor is not None:
        q = q.where(Venue.indoor.is_(indoor))
    if lat is not None and lon is not None:
        la0, la1, lo0, lo1 = box(lat, lon, radius_km)
        q = q.where(Venue.lat.between(la0, la1), Venue.lon.between(lo0, lo1))
    out = [_venue_out(v, lat, lon) for v in db.scalars(q) if sport is None or sport in (v.sports or [])]
    if lat is not None and lon is not None:
        out = [v for v in out if v.distance_km <= radius_km]
        out.sort(key=lambda v: v.distance_km)
    return out[offset : offset + limit]


@router.get("/me/venues", response_model=list[VenueOut])
def my_venues(db: Session = Depends(get_db), user: User = Depends(current_user)):
    """Площадки, которые добавил или которыми владеет пользователь, в том числе ещё на модерации."""
    q = select(Venue).where((Venue.owner_id == user.id) | (Venue.submitted_by == user.id)).order_by(Venue.id)
    return [_venue_out(v, None, None) for v in db.scalars(q)]


@router.get("/venues/{venue_id}", response_model=VenueOut)
def get_venue(venue_id: int, db: Session = Depends(get_db)):
    v = db.get(Venue, venue_id)
    if v is None or v.moderation_status != "published":
        raise HTTPException(404, "Площадка не найдена")
    return _venue_out(v, None, None)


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
    if v is None or v.owner_id != user.id:
        raise HTTPException(404, "Площадка не найдена")
    for key, value in body.model_dump().items():
        if key != "type":
            setattr(v, key, value)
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
