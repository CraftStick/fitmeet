"""Ядро продукта: трёхстороннее согласование занятия.

Статусы заявки:
  sent            спортсмен отправил, ждём тренера
  counter         тренер предложил другое время, ждём спортсмена
  trainer_agreed  тренер согласен, ждём площадку (если она требует согласия)
  venue_agreed    тренер и площадка согласны, ждём финальное подтверждение спортсмена
  confirmed       все согласны, созданы даты занятий
  declined        отказ тренера, площадки или спортсмена
  cancelled       отменена после подтверждения (или спортсменом перед финалом)
  expired         никто не ответил за response_timeout_h
  done            все даты проведены

Для бесплатной площадки (или площадки без владельца) шаг площадки пропускается.
"""
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .config import settings
from .models import (
    Availability,
    Notification,
    Participation,
    SessionInstance,
    SessionRequest,
    TrainerProfile,
    User,
    Venue,
    utcnow,
)

ACTIVE = ("sent", "counter", "trainer_agreed", "venue_agreed")


class WorkflowError(Exception):
    def __init__(self, code: str, message: str, status: int = 409):
        self.code, self.message, self.status = code, message, status
        super().__init__(message)


def notify(db: Session, user_id: int | None, type_: str, **payload) -> None:
    if user_id is not None:
        db.add(Notification(user_id=user_id, type=type_, payload=payload))


def venue_needs_approval(venue: Venue | None) -> bool:
    """Согласие спрашиваем только у платной площадки с владельцем: бесплатной согласовывать нечего."""
    if venue is None or venue.owner_id is None or venue.type == "free_outdoor":
        return False
    return venue.price_cents > 0 or not venue.price_known


def party_of(req: SessionRequest, venue: Venue | None, user: User) -> str | None:
    if user.id == req.athlete_id:
        return "athlete"
    if user.id == req.trainer_id:
        return "trainer"
    if venue is not None and venue.owner_id == user.id:
        return "venue"
    return None


def _participation(db: Session, request_id: int, party: str) -> Participation | None:
    return db.scalar(select(Participation).where(Participation.request_id == request_id, Participation.party == party))


def _local(tz: str, dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc).astimezone(ZoneInfo(tz))


def _covers(db: Session, owner_type: str, owner_id: int, venue: Venue | None, start: datetime, duration: int) -> bool | None:
    """True/False, если у владельца заданы слоты; None, если слотов нет вовсе."""
    rows = db.scalars(select(Availability).where(Availability.owner_type == owner_type, Availability.owner_id == owner_id)).all()
    if not rows:
        return None
    # Время занятия считаем в поясе площадки, без неё — в поясе тренера
    loc = _local(venue.tz if owner_type == "venue" else db.get(TrainerProfile, owner_id).tz, start)
    minute = loc.hour * 60 + loc.minute
    return any(r.weekday == loc.weekday() and r.start_min <= minute and minute + duration <= r.end_min for r in rows)


def weekly_starts(db, trainer_id, start, weeks):
    zone = db.get(TrainerProfile, trainer_id).tz
    local = _local(zone, start)
    for i in range(weeks):
        when = local + timedelta(weeks=i)
        utc = when.astimezone(timezone.utc).replace(tzinfo=None) if i else start
        if _local(zone, utc).hour != when.hour:
            raise WorkflowError("dst_gap", "Выберите другое время из-за перевода часов")
        yield utc


def check_slot(db: Session, trainer_id: int, venue: Venue | None, start: datetime, duration: int, weeks: int, exclude_request: int | None = None, athlete_id: int | None = None) -> None:
    for when in weekly_starts(db, trainer_id, start, weeks):
        if when <= utcnow():
            raise WorkflowError("past", "Время занятия уже прошло", 422)
        ok = _covers(db, "trainer", trainer_id, venue, when, duration)
        if not ok:
            raise WorkflowError("trainer_unavailable", f"У тренера нет свободного слота на {when:%d.%m %H:%M} UTC")
        if venue is not None and venue.owner_id is not None and _covers(db, "venue", venue.id, venue, when, duration) is False:
            raise WorkflowError("venue_closed", f"Площадка закрыта на {when:%d.%m %H:%M} UTC")
        _ensure_free(db, trainer_id, athlete_id, venue, when, duration, exclude_request)


def free_starts(db: Session, trainer_id: int, venue: Venue | None, lo: datetime, hi: datetime, duration: int, weeks: int, athlete_id: int | None = None) -> list[datetime]:
    """Начала занятий по целым часам в [lo, hi), на которые прошла бы заявка: те же проверки, что и при записи."""
    when = lo.replace(minute=0, second=0, microsecond=0)
    if when < lo:
        when += timedelta(hours=1)
    found = []
    while when < hi:
        try:
            check_slot(db, trainer_id, venue, when, duration, weeks, athlete_id=athlete_id)
            found.append(when)
        except WorkflowError:
            pass
        when += timedelta(hours=1)
    return found


def _ensure_free(db: Session, trainer_id: int, athlete_id: int | None, venue: Venue | None, when: datetime, duration: int, exclude_request: int | None) -> None:
    lo, hi = when - timedelta(days=1), when + timedelta(days=1)
    people = [trainer_id] if athlete_id is None else [trainer_id, athlete_id]
    conflicts = [SessionRequest.trainer_id.in_(people), SessionRequest.athlete_id.in_(people)]
    if venue_needs_approval(venue):
        conflicts.append(SessionRequest.venue_id == venue.id)
    rows = db.execute(
        select(SessionInstance, SessionRequest)
        .join(SessionRequest, SessionRequest.id == SessionInstance.request_id)
        .where(or_(*conflicts), SessionInstance.status == "confirmed", SessionInstance.starts_at > lo, SessionInstance.starts_at < hi)
    ).all()
    end = when + timedelta(minutes=duration)
    for inst, other in rows:
        if exclude_request is not None and other.id == exclude_request:
            continue
        if inst.starts_at < end and inst.starts_at + timedelta(minutes=other.duration_min) > when:
            if trainer_id in (other.trainer_id, other.athlete_id):
                raise WorkflowError("slot_taken", "У тренера уже есть занятие в это время")
            if athlete_id in (other.trainer_id, other.athlete_id):
                raise WorkflowError("athlete_busy", "У вас уже есть занятие в это время")
            raise WorkflowError("venue_busy", "Площадка занята в это время")


def create_request(db: Session, athlete: User, trainer_id: int, venue_id: int | None, sport: str, start_at: datetime, duration_min: int, weeks: int, level: str | None = None) -> SessionRequest:
    if trainer_id == athlete.id:
        raise WorkflowError("self_booking", "Нельзя записаться к самому себе", 422)
    profile = db.get(TrainerProfile, trainer_id)
    if profile is None or profile.moderation_status != "published" or not profile.verified_personally:
        raise WorkflowError("trainer_not_found", "Тренер не найден", 404)
    if sport not in (profile.sports or []):
        raise WorkflowError("sport_mismatch", "Тренер не ведёт этот вид спорта", 422)
    if profile.client_gender != "any":
        who = "женщинами" if profile.client_gender == "female" else "мужчинами"
        if athlete.gender is None:
            raise WorkflowError("gender_required", f"Тренер занимается только с {who}. Укажите пол в профиле", 422)
        if athlete.gender != profile.client_gender:
            raise WorkflowError("gender_mismatch", f"Тренер занимается только с {who}", 422)
    level = athlete.level or level
    if not level and len(set(profile.levels)) < 3:
        raise WorkflowError("level_required", "Укажите уровень подготовки в настройках", 422)
    if level and level not in (profile.levels or []):
        raise WorkflowError("level_mismatch", "Тренер не работает с вашим уровнем подготовки", 422)
    venue = None
    if venue_id is not None:
        venue = db.get(Venue, venue_id)
        if venue is None or venue.moderation_status != "published":
            raise WorkflowError("venue_not_found", "Площадка не найдена", 404)
        if venue.source == "osm" and venue.owner_id is None and venue.type != "free_outdoor":
            raise WorkflowError("venue_unclaimed", "Площадка ещё не подтверждена владельцем. Выберите другую или запишитесь без площадки", 422)
    if venue is not None:
        # на бесплатной уличной площадке не запрещаем: поляну в парке используют под разное, да и виды спорта в OSM неполные
        if venue.type != "free_outdoor" and sport not in (venue.sports or []):
            raise WorkflowError("venue_sport", "На этой площадке нет этого вида спорта", 422)
        place = "indoor" if venue.indoor else "outdoor"
        if place not in (profile.places or []):
            raise WorkflowError("place_mismatch", "Тренер занимается только " + ("в зале" if place == "outdoor" else "на улице"), 422)
    if profile.currency != "EUR" or (venue and venue.price_cents and venue.currency != "EUR"):
        raise WorkflowError("currency", "Укажите цену в евро", 422)
    check_slot(db, trainer_id, venue, start_at, duration_min, weeks, athlete_id=athlete.id)

    req = SessionRequest(
        athlete_id=athlete.id, trainer_id=trainer_id, venue_id=venue_id, sport=sport,
        start_at=start_at, duration_min=duration_min, weeks=weeks, status="sent",
        trainer_price_cents=profile.price_cents * duration_min // 60,
        venue_price_cents=(venue.price_cents * duration_min // 60) if venue else 0,
        currency=profile.currency,
    )
    db.add(req)
    db.flush()
    db.add(Participation(request_id=req.id, party="athlete", user_id=athlete.id))
    db.add(Participation(request_id=req.id, party="trainer", user_id=trainer_id))
    if venue_needs_approval(venue):
        db.add(Participation(request_id=req.id, party="venue", user_id=venue.owner_id))
    notify(db, trainer_id, "request_new", request_id=req.id)
    return req


def _touch(req: SessionRequest, status: str | None = None) -> None:
    if status:
        req.status = status
    req.last_activity_at = utcnow()


def decide(db: Session, req: SessionRequest, user: User, decision: str, proposed_start_at: datetime | None = None, comment: str = "") -> SessionRequest:
    venue = db.get(Venue, req.venue_id) if req.venue_id else None
    party = party_of(req, venue, user)
    if party is None:
        raise WorkflowError("forbidden", "Заявка вам недоступна", 403)
    if req.status not in ACTIVE:
        raise WorkflowError("not_active", f"Заявка уже в статусе «{req.status}»")
    if decision not in ("agree", "decline", "counter"):
        raise WorkflowError("bad_decision", "Допустимо: agree, decline, counter", 422)
    part = _participation(db, req.id, party)
    now = utcnow()
    venue_part = _participation(db, req.id, "venue")
    needs_venue = venue_part is not None
    if venue_part and venue_part.user_id in (req.trainer_id, req.athlete_id):
        needs_venue = False
        if decision == "agree":
            venue_part.decision = "agreed"
            venue_part.decided_at = now

    if party == "trainer":
        if req.status != "sent":
            raise WorkflowError("invalid_state", "Тренер отвечает только на новую заявку")
        if decision == "agree":
            part.decision = "agreed"
            _touch(req, "trainer_agreed" if needs_venue else "venue_agreed")
            notify(db, req.athlete_id, "trainer_agreed", request_id=req.id)
            if needs_venue:
                notify(db, venue.owner_id, "request_for_venue", request_id=req.id)
            else:
                notify(db, req.athlete_id, "need_final_confirm", request_id=req.id)
        elif decision == "decline":
            part.decision = "declined"
            _touch(req, "declined")
            notify(db, req.athlete_id, "request_declined", request_id=req.id, by="trainer")
        else:
            if proposed_start_at is None:
                raise WorkflowError("proposed_required", "Укажите новое время", 422)
            check_slot(db, req.trainer_id, venue, proposed_start_at, req.duration_min, req.weeks, exclude_request=req.id, athlete_id=req.athlete_id)
            part.decision = "countered"
            req.proposed_start_at = proposed_start_at
            _touch(req, "counter")
            notify(db, req.athlete_id, "counter_offer", request_id=req.id, start_at=proposed_start_at.isoformat())

    elif party == "venue":
        if req.status != "trainer_agreed":
            raise WorkflowError("invalid_state", "Площадка отвечает после согласия тренера")
        if decision == "agree":
            part.decision = "agreed"
            _touch(req, "venue_agreed")
            notify(db, req.athlete_id, "venue_agreed", request_id=req.id)
            notify(db, req.athlete_id, "need_final_confirm", request_id=req.id)
        elif decision == "decline":
            part.decision = "declined"
            _touch(req, "declined")
            for uid in (req.athlete_id, req.trainer_id):
                notify(db, uid, "request_declined", request_id=req.id, by="venue")
        else:
            raise WorkflowError("invalid_state", "Площадка может только согласиться или отказать")

    else:  # athlete
        if req.status == "counter":
            if decision == "agree":
                check_slot(db, req.trainer_id, venue, req.proposed_start_at, req.duration_min, req.weeks, exclude_request=req.id, athlete_id=req.athlete_id)
                req.start_at, req.proposed_start_at = req.proposed_start_at, None
                _participation(db, req.id, "trainer").decision = "agreed"
                _touch(req, "trainer_agreed" if needs_venue else "venue_agreed")
                if needs_venue:
                    notify(db, venue.owner_id, "request_for_venue", request_id=req.id)
                else:
                    notify(db, req.athlete_id, "need_final_confirm", request_id=req.id)
            elif decision == "decline":
                part.decision = "declined"
                _touch(req, "declined")
                notify(db, req.trainer_id, "request_declined", request_id=req.id, by="athlete")
            else:
                raise WorkflowError("invalid_state", "На встречное предложение можно ответить agree или decline")
        elif req.status == "venue_agreed":
            if decision == "agree":
                _confirm(db, req, part)
            elif decision == "decline":
                part.decision = "declined"
                _touch(req, "cancelled")
                notify(db, req.trainer_id, "request_cancelled", request_id=req.id, by="athlete")
                if needs_venue:
                    notify(db, venue.owner_id, "request_cancelled", request_id=req.id, by="athlete")
            else:
                raise WorkflowError("invalid_state", "Финальный ответ: agree или decline")
        else:
            raise WorkflowError("invalid_state", "Сейчас от спортсмена ничего не требуется")

    part.comment = comment[:300]
    part.decided_at = now
    return req


def _confirm(db: Session, req: SessionRequest, part: Participation) -> None:
    venue = db.get(Venue, req.venue_id) if req.venue_id else None
    # Разные заявки могут конкурировать за одних участников и одну площадку.
    people = [req.athlete_id, req.trainer_id]
    db.execute(select(User.id).where(User.id.in_(people)).order_by(User.id).with_for_update()).all()
    if venue:
        db.execute(select(Venue.id).where(Venue.id == venue.id).with_for_update()).all()
    check_slot(db, req.trainer_id, venue, req.start_at, req.duration_min, req.weeks, exclude_request=req.id, athlete_id=req.athlete_id)
    part.decision = "agreed"
    for when in weekly_starts(db, req.trainer_id, req.start_at, req.weeks):
        db.add(SessionInstance(request_id=req.id, starts_at=when))
    _touch(req, "confirmed")
    notify(db, req.trainer_id, "session_confirmed", request_id=req.id)
    if venue_needs_approval(venue):
        notify(db, venue.owner_id, "session_confirmed", request_id=req.id)


def _others(req: SessionRequest, venue: Venue | None, me: User) -> list[int]:
    ids = {req.athlete_id, req.trainer_id}
    if venue_needs_approval(venue):
        ids.add(venue.owner_id)
    ids.discard(me.id)
    return sorted(ids)


def cancel_request(db: Session, req: SessionRequest, user: User) -> SessionRequest:
    venue = db.get(Venue, req.venue_id) if req.venue_id else None
    if party_of(req, venue, user) is None:
        raise WorkflowError("forbidden", "Заявка вам недоступна", 403)
    if req.status not in ACTIVE + ("confirmed",):
        raise WorkflowError("not_active", f"Заявку в статусе «{req.status}» отменить нельзя")
    now = utcnow()
    ahead = select(SessionInstance).where(SessionInstance.request_id == req.id, SessionInstance.status == "confirmed", SessionInstance.starts_at > now)
    if req.status == "confirmed" and db.scalars(ahead).first() is None:
        raise WorkflowError("nothing_to_cancel", "Все занятия уже прошли, отменять нечего")
    for inst in db.scalars(ahead):
        inst.status = "cancelled"
        inst.cancelled_by = user.id
        inst.late_cancel = inst.starts_at - now < timedelta(hours=settings.free_cancel_h)
    _touch(req, "cancelled")
    for uid in _others(req, venue, user):
        notify(db, uid, "request_cancelled", request_id=req.id, by_user=user.id)
    return req


def cancel_instance(db: Session, inst: SessionInstance, user: User) -> SessionInstance:
    req = db.get(SessionRequest, inst.request_id)
    venue = db.get(Venue, req.venue_id) if req.venue_id else None
    if party_of(req, venue, user) is None:
        raise WorkflowError("forbidden", "Занятие вам недоступно", 403)
    now = utcnow()
    if inst.status != "confirmed" or inst.starts_at <= now:
        raise WorkflowError("not_cancellable", "Это занятие отменить нельзя")
    inst.status = "cancelled"
    inst.cancelled_by = user.id
    inst.late_cancel = inst.starts_at - now < timedelta(hours=settings.free_cancel_h)
    left = db.scalar(select(SessionInstance.id).where(SessionInstance.request_id == req.id, SessionInstance.status == "confirmed", SessionInstance.id != inst.id))
    if left is None and req.status == "confirmed":
        _touch(req, "cancelled")
    for uid in _others(req, venue, user):
        notify(db, uid, "session_cancelled", request_id=req.id, instance_id=inst.id, starts_at=inst.starts_at.isoformat(), late=inst.late_cancel)
    return inst


def expire_past(db: Session, now: datetime | None = None) -> int:
    """Только заявки, чьё время уже наступило: согласовывать там нечего."""
    return expire_stale(db, now, quiet=False)


def expire_stale(db: Session, now: datetime | None = None, quiet: bool = True) -> int:
    """Заявки без ответа дольше response_timeout_h, а также те, чьё время уже наступило, закрываются автоматически."""
    now = now or utcnow()
    limit = now - timedelta(hours=settings.response_timeout_h) if quiet else datetime.min
    stale = db.scalars(select(SessionRequest).where(SessionRequest.status.in_(ACTIVE), or_(SessionRequest.last_activity_at < limit, SessionRequest.start_at <= now))).all()
    for req in stale:
        req.status = "expired"
        for uid in {req.athlete_id, req.trainer_id}:
            notify(db, uid, "request_expired", request_id=req.id)
    return len(stale)


def mark_done(db: Session, now: datetime | None = None) -> int:
    now = now or utcnow()
    n = 0
    rows = db.execute(
        select(SessionInstance, SessionRequest).join(SessionRequest, SessionRequest.id == SessionInstance.request_id).where(SessionInstance.status == "confirmed")
    ).all()
    touched = set()
    for inst, req in rows:
        if inst.starts_at + timedelta(minutes=req.duration_min) < now:
            inst.status = "done"
            touched.add(req.id)
            n += 1
    db.flush()
    for rid in touched:
        req = db.get(SessionRequest, rid)
        if req.status == "confirmed" and db.scalar(select(SessionInstance.id).where(SessionInstance.request_id == rid, SessionInstance.status == "confirmed")) is None:
            req.status = "done"
            notify(db, req.athlete_id, "session_done", request_id=rid)
    return n
