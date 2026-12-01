from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..delivery import DeliveryError, send_sms
from ..models import OtpCode, User, utcnow
from ..schemas import OtpRequest, OtpRequestOut, OtpVerify, RefreshIn, Tokens
from ..security import PHONE_RE, codes_equal, decode_token, hash_code, make_token, new_code

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/otp/request", response_model=OtpRequestOut)
def request_otp(body: OtpRequest, db: Session = Depends(get_db)):
    if not PHONE_RE.match(body.phone):
        raise HTTPException(422, "Телефон в международном формате, например +491512345678")
    hour_ago = utcnow() - timedelta(hours=1)
    sent = db.scalar(select(func.count()).select_from(OtpCode).where(OtpCode.phone == body.phone, OtpCode.created_at > hour_ago))
    if sent >= settings.otp_max_requests_per_hour:
        raise HTTPException(429, "Слишком много запросов кода. Попробуйте позже")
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
    otp = db.scalar(select(OtpCode).where(OtpCode.phone == body.phone, OtpCode.used.is_(False)).order_by(OtpCode.id.desc()))
    if otp is None or otp.expires_at < utcnow():
        raise HTTPException(400, "Код истёк. Запросите новый")
    if otp.attempts >= settings.otp_max_attempts:
        raise HTTPException(429, "Слишком много попыток. Запросите новый код")
    otp.attempts += 1
    if not codes_equal(otp.code_hash, hash_code(body.phone, body.code)):
        db.commit()
        raise HTTPException(400, "Неверный код")
    otp.used = True
    user = db.scalar(select(User).where(User.phone == body.phone))
    is_new = user is None
    if is_new:
        user = User(phone=body.phone, is_admin=body.phone in settings.admin_phones)
        db.add(user)
    db.commit()
    return Tokens(access_token=make_token(user.id, "access"), refresh_token=make_token(user.id, "refresh"), is_new_user=is_new)


@router.post("/refresh", response_model=Tokens)
def refresh(body: RefreshIn, db: Session = Depends(get_db)):
    uid = decode_token(body.refresh_token, "refresh")
    if db.get(User, uid) is None:
        raise HTTPException(401, "Пользователь не найден")
    return Tokens(access_token=make_token(uid, "access"), refresh_token=make_token(uid, "refresh"))
