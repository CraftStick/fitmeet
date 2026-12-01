"""Демо-режим (DEMO_MODE=1) для показа заказчику.

Площадки, импортированные из OpenStreetMap, получают условные цены и демо-владельца, поэтому выглядят
подтверждёнными и доступны для записи. Это НЕ реальные данные: в приложении при этом показывается плашка «Демо».
На проде DEMO_MODE должен быть 0.
"""
import zlib

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .models import Availability, User, Venue

DAY_SLOTS = [(d, 7 * 60, 23 * 60) for d in range(7)]


def demo_price_cents(osm_id: str, vtype: str, sports: list[str]) -> int:
    """Стабильная условная цена за час: для одной и той же площадки всегда одинаковая."""
    h = zlib.crc32(osm_id.encode())
    lo, hi = (1800, 3500) if ({"tennis", "padel"} & set(sports)) else (500, 1200) if "swimming" in sports else (800, 2500)
    return (lo + h % (hi - lo + 1)) // 50 * 50  # шаг 0,50 €


def demo_owner(db: Session) -> User:
    u = db.scalar(select(User).where(User.phone == settings.demo_owner_phone))
    if u is None:
        u = User(phone=settings.demo_owner_phone, name="Демо-владелец площадок", roles=["athlete", "venue"])
        db.add(u)
        db.flush()
    elif "venue" not in u.roles:
        u.roles = [*u.roles, "venue"]
    return u


def upgrade_osm_venues(db: Session) -> int:
    """Делает импортированные площадки без владельца «подтверждёнными»: цена, владелец, расписание."""
    todo = db.scalars(select(Venue).where(Venue.source == "osm", Venue.owner_id.is_(None), Venue.type != "free_outdoor")).all()
    if not todo:
        return 0
    owner = demo_owner(db)
    for v in todo:
        v.owner_id = owner.id
        v.price_cents, v.price_known = demo_price_cents(v.osm_id or str(v.id), v.type, v.sports or []), True
        v.hours = v.hours or "07:00–23:00"
        if db.scalar(select(Availability.id).where(Availability.owner_type == "venue", Availability.owner_id == v.id).limit(1)) is None:
            db.add_all(Availability(owner_type="venue", owner_id=v.id, weekday=d, start_min=a, end_min=b) for d, a, b in DAY_SLOTS)
    db.commit()
    return len(todo)
