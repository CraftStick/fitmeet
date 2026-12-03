"""Свои аватарки. Клиент заранее кадрирует фото в квадрат и уменьшает его, сервер хранит готовый файл."""
import time

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, undefer

from ..db import get_db
from ..models import User
from ..security import current_user

router = APIRouter(tags=["avatars"])
MAX_BYTES = 400_000


def sniff(data: bytes) -> str | None:
    """Тип по первым байтам: верить заголовку запроса нельзя."""
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


@router.put("/me/avatar")
async def put_avatar(request: Request, db: Session = Depends(get_db), user: User = Depends(current_user)):
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > MAX_BYTES:
        raise HTTPException(413, "Фото слишком большое")
    data = await request.body()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Фото слишком большое")
    mime = sniff(data)
    if mime is None:
        raise HTTPException(415, "Нужен файл JPEG, PNG или WebP")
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
