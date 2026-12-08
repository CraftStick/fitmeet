import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..delivery import DeliveryError, send_sms
from ..models import OtpCode, RevokedSession, User, utcnow
from ..schemas import OtpRequest, OtpRequestOut, OtpVerify, RefreshIn, Tokens
from ..security import PHONE_RE, active_session, codes_equal, token_session, hash_code, make_token, new_code, require_login_phone

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/otp/request", response_model=OtpRequestOut)
def request_otp(body: OtpRequest, db: Session = Depends(get_db)):
    if not PHONE_RE.match(body.phone):
        raise HTTPException(422, "Телефон в международном формате, например +491512345678")
    require_login_phone(body.phone)
    hour_ago = utcnow() - timedelta(hours=1)
    sent = db.scalar(select(func.count()).select_from(OtpCode).where(OtpCode.phone == body.phone, OtpCode.created_at > hour_ago))
    if sent >= settings.otp_max_requests_per_hour:
        raise HTTPException(429, "Слишком много запросов кода. Попробуйте позже")
    db.execute(update(OtpCode).where(OtpCode.phone == body.phone, OtpCode.used.is_(False)).values(used=True))
    code = new_code()
    db.add(OtpCode(phone=body.phone, code_hash=hash_code(body.phone, code), expires_at=utcnow() + timedelta(seconds=settings.otp_ttl_sec)))
    db.commit()
    try:
        send_sms(body.phone, f"FitMeet: ваш код {code}")
    except DeliveryError:
        raise HTTPException(503, "Не удалось отправить SMS. Попробуйте позже")
    return OtpRequestOut(dev_code=code if settings.otp_dev_mode else None)


@router.post("/otp/verify", response_model=Tokens)
def verify_otp(body: OtpVerify, db: Session = Depends(get_db)):
    require_login_phone(body.phone)
    otp = db.scalar(select(OtpCode).where(OtpCode.phone == body.phone).order_by(OtpCode.id.desc()).limit(1).with_for_update())
    if otp is None or otp.used or otp.expires_at < utcnow():
        raise HTTPException(400, "Код истёк. Запросите новый")
    if otp.attempts >= settings.otp_max_attempts:
        raise HTTPException(429, "Слишком много попыток. Запросите новый код")
    otp.attempts += 1
    if not codes_equal(otp.code_hash, hash_code(body.phone, body.code)):
        db.commit()
        raise HTTPException(400, "Неверный код")
    consumed = db.execute(update(OtpCode).where(OtpCode.id == otp.id, OtpCode.used.is_(False)).values(used=True))
    if not consumed.rowcount:
        raise HTTPException(400, "Код уже использован")
    user = db.scalar(select(User).where(User.phone == body.phone))
    is_new = user is None
    if is_new:
        user = User(phone=body.phone, is_admin=body.phone in settings.admin_phones)
        db.add(user)
    db.commit()
    sid = secrets.token_hex(16)
    return Tokens(access_token=make_token(user.id, "access", sid), refresh_token=make_token(user.id, "refresh", sid), is_new_user=is_new)


@router.post("/refresh", response_model=Tokens)
def refresh(body: RefreshIn, db: Session = Depends(get_db)):
    uid, sid = active_session(db, body.refresh_token, "refresh")
    user = db.get(User, uid)
    if user is None:
        raise HTTPException(401, "Пользователь не найден")
    require_login_phone(user.phone)
    return Tokens(access_token=make_token(uid, "access", sid), refresh_token=make_token(uid, "refresh", sid))


@router.post("/logout")
def logout(body: RefreshIn, db: Session = Depends(get_db)):
    _, sid = token_session(body.refresh_token, "refresh")
    db.execute(delete(RevokedSession).where(RevokedSession.expires_at < utcnow()))
    if not db.get(RevokedSession, sid):
        db.add(RevokedSession(sid=sid, expires_at=utcnow() + timedelta(days=settings.refresh_ttl_days,
                                                                    minutes=settings.access_ttl_min)))
    db.commit()
    return {"ok": True}
