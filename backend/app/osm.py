"""Импорт спортивных объектов из OpenStreetMap (Overpass API).

Загружаем «по требованию»: когда пользователь смотрит район, мы один раз (и раз в 30 дней) забираем
квадрат карты и сохраняем объекты как неподтверждённые площадки. Данные © OpenStreetMap contributors (ODbL).
"""
import logging
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import timedelta
from math import floor

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import demo
from .config import settings
from .geo import box, guess_tz, haversine_km
from .models import OsmTile, Venue, utcnow

log = logging.getLogger("fitmeet.osm")

TILE = 0.1  # градусов, примерно 11 x 7 км
MAX_TILES_PER_CALL = 12  # остальные подгрузятся при следующем обращении
OVERPASS_ATTEMPTS = 4  # публичные зеркала периодически отдают ошибки: пробуем несколько раз
MAX_RADIUS_KM = 15
REFRESH = timedelta(days=30)
PUBLIC_ENDPOINTS = (
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://ovp.dresel.systems/api/interpreter",
    "https://maps.vk.com/osm/tools/overpass/api/interpreter",
)
USER_AGENT = "FitMeet/0.1 (sports venue finder)"

SPORT_MAP = {
    "tennis": "tennis", "padel": "padel", "running": "running", "athletics": "running", "yoga": "yoga",
    "fitness": "fitness", "gym": "fitness", "multi": "fitness", "swimming": "swimming", "soccer": "football", "football": "football",
    "basketball": "basketball", "boxing": "boxing", "crossfit": "crossfit",
    "table_tennis": "table_tennis", "badminton": "badminton", "squash": "squash", "volleyball": "volleyball", "beachvolleyball": "beach_volleyball",
    "handball": "handball", "rugby_union": "rugby", "rugby_league": "rugby", "rugby": "rugby", "field_hockey": "hockey", "hockey": "hockey", "ice_hockey": "ice_hockey",
    "baseball": "baseball", "cricket": "cricket", "futsal": "futsal", "kickboxing": "kickboxing", "wrestling": "wrestling", "judo": "judo", "karate": "karate",
    "taekwondo": "taekwondo", "fencing": "fencing", "aikido": "aikido", "climbing": "climbing", "bouldering": "bouldering", "skiing": "skiing", "ice_skating": "ice_skating",
    "skateboard": "skateboarding", "roller_skating": "roller", "golf": "golf", "archery": "archery", "shooting": "shooting", "bowls": "bowling", "10pin": "bowling",
    "billiards": "billiards", "pool": "billiards", "equestrian": "horse_riding", "cycling": "cycling", "diving": "diving", "rowing": "rowing", "canoe": "kayak",
    "sailing": "sailing", "surfing": "surfing", "dance": "dance", "gymnastics": "gymnastics", "pilates": "pilates", "weightlifting": "weightlifting",
    "powerlifting": "powerlifting", "bodybuilding": "bodybuilding", "parkour": "parkour", "water_polo": "water_polo", "triathlon": "triathlon",
}
LEISURE = "fitness_centre|sports_centre|swimming_pool|pitch|track"


class OsmError(Exception):
    pass


def tile_keys(lat: float, lon: float, radius_km: float) -> list[tuple[int, int]]:
    la0, la1, lo0, lo1 = box(lat, lon, min(radius_km, MAX_RADIUS_KM))
    return [(i, j) for i in range(floor(la0 / TILE), floor(la1 / TILE) + 1) for j in range(floor(lo0 / TILE), floor(lo1 / TILE) + 1)]


def _query(boxes: list[tuple[float, float, float, float]]) -> str:
    parts = "".join(f'nwr["leisure"~"^({LEISURE})$"]["name"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});' for s, w, n, e in boxes)
    return f"[out:json][timeout:30];({parts});out center tags 8000;"


def _ask(url: str, query: str) -> list[dict]:
    last: Exception | None = None
    for attempt in range(1, OVERPASS_ATTEMPTS + 1):
        try:
            r = httpx.post(url, data={"data": query}, headers={"User-Agent": USER_AGENT}, timeout=60)
            r.raise_for_status()
            payload = r.json()
            if not isinstance(payload, dict) or not isinstance(payload.get("elements"), list):
                raise ValueError("unexpected Overpass response")
            if payload.get("remark"):
                raise OsmError(str(payload["remark"]))
            return payload["elements"]
        except OsmError:
            raise
        except httpx.HTTPStatusError as e:
            status = e.response.status_code
            if status != 429 and status < 500:
                raise OsmError(str(e))
            last = e
            log.warning("overpass %s failed (attempt %d/%d): %s", url, attempt, OVERPASS_ATTEMPTS, e)
            if attempt < OVERPASS_ATTEMPTS:
                time.sleep(attempt)
        except httpx.HTTPError as e:
            raise OsmError(str(e))
        except Exception as e:  # noqa: BLE001 - битое зеркало может ответить снова
            last = e
            log.warning("overpass %s failed (attempt %d/%d): %s", url, attempt, OVERPASS_ATTEMPTS, e)
    raise OsmError(str(last))


def _fetch_query(query: str) -> list[dict]:
    """Спрашиваем все зеркала одновременно и берём самый быстрый ответ: публичные серверы то тормозят, то отдают ошибки."""
    endpoints = ([settings.overpass_url] if settings.overpass_url else []) + list(PUBLIC_ENDPOINTS)
    pool = ThreadPoolExecutor(max_workers=len(endpoints))
    futures = {pool.submit(_ask, u, query): u for u in endpoints}
    last: Exception | None = None
    try:
        for f in as_completed(futures):
            try:
                return f.result()
            except Exception as e:  # noqa: BLE001 - ждём следующее зеркало
                last = e
                log.warning("overpass %s failed: %s", futures[f], e)
    finally:
        pool.shutdown(wait=False, cancel_futures=True)
    raise OsmError(str(last))


def fetch_overpass(boxes: list[tuple[float, float, float, float]]) -> list[dict]:
    """Загружает данные по квадратам (south, west, north, east) по отдельности: так публичные зеркала не упираются в таймаут."""
    if not boxes:
        return []
    if len(boxes) == 1:
        return _fetch_query(_query(boxes))
    results: list[dict] = []
    errors: list[Exception] = []
    with ThreadPoolExecutor(max_workers=min(2, len(boxes))) as pool:
        futures = [pool.submit(_fetch_query, _query([b])) for b in boxes]
        for f in futures:
            try:
                results.extend(f.result())
            except Exception as exc:  # noqa: BLE001 - дождёмся остальных и покажем ошибку
                errors.append(exc)
    if errors:
        raise OsmError(str(errors[0]))
    return results


def _sports(tags: dict, leisure: str) -> list[str]:
    found = []
    for raw in (tags.get("sport") or "").split(";"):
        mapped = SPORT_MAP.get(raw.strip().lower())
        if mapped and mapped not in found:
            found.append(mapped)
    if not found:
        found = {"fitness_centre": ["fitness"], "swimming_pool": ["swimming"], "sports_centre": ["fitness"]}.get(leisure, [])
    return found


def element_to_venue(el: dict) -> dict | None:
    """OSM-объект -> поля Venue или None, если объект нам не подходит."""
    tags = el.get("tags") or {}
    leisure = tags.get("leisure", "")
    name = (tags.get("name") or "").strip()
    lat = el.get("lat") or (el.get("center") or {}).get("lat")
    lon = el.get("lon") or (el.get("center") or {}).get("lon")
    if not name or lat is None or lon is None:
        return None  # безымянные площадки не берём: в списке они были бы шумом
    if tags.get("access") in ("private", "no", "customers", "members") and leisure in ("pitch", "track"):
        return None
    sports = _sports(tags, leisure)
    if not sports:
        return None
    fee = tags.get("fee")
    if leisure in ("pitch", "track"):
        typ, indoor = ("paid", False) if fee == "yes" else ("free_outdoor", False)
        known = fee != "yes"
    elif leisure == "fitness_centre":
        typ, indoor, known = "fitness_center", True, fee == "no"
    else:  # sports_centre, swimming_pool
        typ, indoor, known = "paid", tags.get("indoor") == "yes", fee == "no"
    street = " ".join(x for x in (tags.get("addr:street"), tags.get("addr:housenumber")) if x)
    address = ", ".join(x for x in (street, tags.get("addr:city")) if x)[:255]
    return {
        "name": name[:160], "type": typ, "indoor": indoor, "address": address, "lat": float(lat), "lon": float(lon),
        "price_cents": 0, "price_known": known, "hours": (tags.get("opening_hours") or "")[:80], "tz": guess_tz(float(lat), float(lon)),
        "sports": sports[:10],
    }


def sync_area(db: Session, lat: float, lon: float, radius_km: float) -> dict:
    """Подгружает из OSM те квадраты вокруг точки, которых у нас ещё нет (или они старше 30 дней)."""
    keys = tile_keys(lat, lon, radius_km)
    now = utcnow()
    have = {t.key: t for t in db.scalars(select(OsmTile).where(OsmTile.key.in_([f"{i}:{j}" for i, j in keys])))}
    stale = [(i, j) for i, j in keys if f"{i}:{j}" not in have or now - have[f"{i}:{j}"].fetched_at > REFRESH]
    if not stale:
        if settings.demo_mode:
            demo.upgrade_osm_venues(db)
        return {"imported": 0, "tiles": 0}
    stale.sort(key=lambda t: haversine_km(lat, lon, (t[0] + 0.5) * TILE, (t[1] + 0.5) * TILE))  # сначала ближайшие к пользователю
    stale = stale[:MAX_TILES_PER_CALL]
    elements = fetch_overpass([(i * TILE, j * TILE, (i + 1) * TILE, (j + 1) * TILE) for i, j in stale])

    imported = 0
    existing = {v.osm_id: v for v in db.scalars(select(Venue).where(Venue.osm_id.is_not(None)))}
    for el in elements:
        fields = element_to_venue(el)
        osm_id = f"{el.get('type')}/{el.get('id')}"
        if fields is None or not el.get("id"):
            continue
        v = existing.get(osm_id)
        if v is None:
            v = Venue(osm_id=osm_id, source="osm", submitted_by=None, owner_id=None, moderation_status="published", **fields)
            db.add(v)
            existing[osm_id] = v
            imported += 1
        elif v.owner_id is None:  # заявленные владельцами площадки не перезаписываем
            for k, val in fields.items():
                setattr(v, k, val)
    for i, j in stale:
        key = f"{i}:{j}"
        t = have.get(key) or OsmTile(key=key)
        t.fetched_at, t.count = now, imported
        db.add(t)
    db.commit()
    if settings.demo_mode:
        demo.upgrade_osm_venues(db)
    return {"imported": imported, "tiles": len(stale)}
