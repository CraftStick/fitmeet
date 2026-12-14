import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .models import RevokedSession, User, utcnow

PHONE_RE = re.compile(r"^\+[1-9]\d{7,14}$")  # E.164
bearer = HTTPBearer(auto_error=False)


DEMO_PHONES = frozenset({
    "+491510000010", "+491510000011", "+491510000012", "+491510000013",
    "+491510000022", "+490000000001",
})
DEMO_PREFIXES = ("+4915100001",)  # +491510000100–199: запас тестовых профилей для демо


def require_login_phone(phone: str) -> None:
    if settings.demo_mode and phone not in DEMO_PHONES and phone != settings.demo_owner_phone and not phone.startswith(DEMO_PREFIXES):
        raise HTTPException(403, "Вход доступен только по тестовым номерам")


def hash_code(phone: str, code: str) -> str:
    return hashlib.sha256(f"{phone}:{code}:{settings.jwt_secret}".encode()).hexdigest()


def new_code() -> str:
    return f"{secrets.randbelow(10000):04d}"


def codes_equal(a: str, b: str) -> bool:
    return hmac.compare_digest(a, b)


def make_token(user_id: int, kind: str, sid: str | None = None) -> str:
    ttl = timedelta(minutes=settings.access_ttl_min) if kind == "access" else timedelta(days=settings.refresh_ttl_days)
    payload = {"sid": sid or secrets.token_hex(16), "sub": str(user_id), "type": kind, "exp": datetime.now(timezone.utc) + ttl}
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def token_session(token: str, kind: str) -> tuple[int, str]:
    try:
        data = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Недействительный токен")
    if data.get("type") != kind:
        raise HTTPException(401, "Неверный тип токена")
    return int(data["sub"]), data.get("sid") or hashlib.sha256(token.encode()).hexdigest()


def active_session(db: Session, token: str, kind: str) -> tuple[int, str]:
    uid, sid = token_session(token, kind)
    if db.get(RevokedSession, sid):
        raise HTTPException(401, "Сеанс завершён")
    return uid, sid


def current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User:
    if creds is None:
        raise HTTPException(401, "Нужна авторизация")
    uid, _ = active_session(db, creds.credentials, "access")
    user = db.get(User, uid)
    if user is None:
        raise HTTPException(401, "Пользователь не найден")
    require_login_phone(user.phone)
    now = utcnow()
    if user.last_seen_at is None or now - user.last_seen_at > timedelta(seconds=30):  # не чаще раза в 30 с
        user.last_seen_at = now
        db.commit()
    return user


def admin_user(user: User = Depends(current_user)) -> User:
    if not user.is_admin:
        raise HTTPException(403, "Только для администратора")
    return user
