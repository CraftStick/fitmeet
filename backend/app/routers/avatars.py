from io import BytesIO
from PIL import Image
"""Свои аватарки. Клиент заранее кадрирует фото в квадрат и уменьшает его, сервер хранит готовый файл."""
import time

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, undefer

from ..db import get_db
from ..models import User, Venue
from ..security import current_user

router = APIRouter(tags=["avatars"])
MAX_BYTES = 400_000


async def read_photo(request: Request) -> tuple[bytes, str]:
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_BYTES:
            raise HTTPException(413, "Фото слишком большое")
        data.extend(chunk)
    try:
        with Image.open(BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as image:
            if image.width * image.height > 12_000_000 or getattr(image, "is_animated", False):
                raise HTTPException(415, "Нужно статичное фото до 12 Мп")
            image.load()
            return bytes(data), Image.MIME[image.format]
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        raise HTTPException(415, "Нужен файл JPEG, PNG или WebP")


@router.put("/me/avatar")
async def put_avatar(request: Request, db: Session = Depends(get_db), user: User = Depends(current_user)):
    data, mime = await read_photo(request)
    user.avatar, user.avatar_mime = data, mime
    user.avatar_v = max((user.avatar_v or 0) + 1, int(time.time()))  # не повторяется и после удаления: кэш не отдаст старое фото
    db.commit()
    return {"avatar_v": user.avatar_v}


@router.delete("/me/avatar")
def delete_avatar(db: Session = Depends(get_db), user: User = Depends(current_user)):
    user.avatar, user.avatar_mime = None, ""
    user.avatar_v = 0  # 0 = фото нет
    db.commit()
    return {"avatar_v": 0}


@router.get("/users/{user_id}/avatar")
def get_avatar(user_id: int, db: Session = Depends(get_db)):
    """Открыто без входа: картинку подставляют в <img>, а он не умеет слать токен. Адрес зависит от версии (?v=)."""
    u = db.scalar(select(User).options(undefer(User.avatar)).where(User.id == user_id))
    if u is None or not u.avatar:
        raise HTTPException(404, "Нет фото")
    return Response(u.avatar, media_type=u.avatar_mime or "image/jpeg", headers={
        "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'"})


# ---------- фото площадок: то же самое, но грузит владелец площадки ----------

def _my_venue(venue_id: int, db: Session, user: User) -> Venue:
    v = db.get(Venue, venue_id)
    if v is None or not (v.owner_id == user.id or (v.owner_id is None and v.submitted_by == user.id) or user.is_admin):
        raise HTTPException(404, "Площадка не найдена")
    return v


@router.put("/me/venues/{venue_id}/photo")
async def put_venue_photo(venue_id: int, request: Request, db: Session = Depends(get_db), user: User = Depends(current_user)):
    v = _my_venue(venue_id, db, user)
    data, mime = await read_photo(request)
    v.photo, v.photo_mime = data, mime
    v.photo_v = max((v.photo_v or 0) + 1, int(time.time()))
    db.commit()
    return {"photo_v": v.photo_v}


@router.delete("/me/venues/{venue_id}/photo")
def delete_venue_photo(venue_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    v = _my_venue(venue_id, db, user)
    v.photo, v.photo_mime = None, ""
    v.photo_v = 0
    db.commit()
    return {"photo_v": 0}


@router.get("/venues/{venue_id}/photo")
def get_venue_photo(venue_id: int, db: Session = Depends(get_db)):
    """Открыто без входа, как и аватарки: картинку подставляют в <img>."""
    v = db.scalar(select(Venue).options(undefer(Venue.photo)).where(Venue.id == venue_id))
    if v is None or v.moderation_status != "published" or not v.photo:
        raise HTTPException(404, "Нет фото")
    return Response(v.photo, media_type=v.photo_mime or "image/jpeg", headers={
        "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'"})
