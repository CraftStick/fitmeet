import os


def _bool(name: str, default: str) -> bool:
    return os.getenv(name, default).lower() in ("1", "true", "yes")


class Settings:
    database_url: str = os.getenv("DATABASE_URL", "sqlite:///./fitmeet.db")
    jwt_secret: str = os.getenv("JWT_SECRET", "dev-secret-change-me-0123456789abcdef")
    access_ttl_min: int = int(os.getenv("ACCESS_TTL_MIN", "15"))
    refresh_ttl_days: int = int(os.getenv("REFRESH_TTL_DAYS", "30"))

    # В dev-режиме код из SMS возвращается в ответе. В проде обязательно 0.
    otp_dev_mode: bool = _bool("OTP_DEV_MODE", "1")
    otp_ttl_sec: int = 300
    otp_max_attempts: int = 5
    otp_max_requests_per_hour: int = 5

    # Номера, которым при входе выдаётся роль администратора (через запятую).
    admin_phones: set[str] = {p.strip() for p in os.getenv("ADMIN_PHONES", "").split(",") if p.strip()}

    # SMS (Twilio). Без этих переменных на проде вход по SMS вернёт 503.
    twilio_sid: str = os.getenv("TWILIO_ACCOUNT_SID", "")
    twilio_token: str = os.getenv("TWILIO_AUTH_TOKEN", "")
    twilio_from: str = os.getenv("TWILIO_FROM", "")

    # E-mail (SMTP)
    smtp_host: str = os.getenv("SMTP_HOST", "")
    smtp_port: int = int(os.getenv("SMTP_PORT", "587"))
    smtp_user: str = os.getenv("SMTP_USER", "")
    smtp_password: str = os.getenv("SMTP_PASSWORD", "")
    smtp_from: str = os.getenv("SMTP_FROM", "")

    # Web Push (VAPID). Ключи: `vapid --gen` из пакета py-vapid.
    vapid_private_key: str = os.getenv("VAPID_PRIVATE_KEY", "")
    vapid_public_key: str = os.getenv("VAPID_PUBLIC_KEY", "")
    vapid_subject: str = os.getenv("VAPID_SUBJECT", "mailto:admin@example.com")

    # Свой сервер Overpass (OpenStreetMap) для импорта площадок. Пусто: публичные зеркала (общие, могут тормозить).
    overpass_url: str = os.getenv("OVERPASS_URL", "")

    # Условные курсы для показа цен в выбранной валюте (за 1 EUR). Платежи в приложении имитируются.
    fx_usd: float = float(os.getenv("FX_USD", "1.1"))
    fx_rub: float = float(os.getenv("FX_RUB", "100"))

    # Демо для заказчика: импортированные площадки получают условные цены и демо-владельца. На проде 0.
    demo_mode: bool = _bool("DEMO_MODE", "0")
    demo_owner_phone: str = os.getenv("DEMO_OWNER_PHONE", "+491510000021")

    # Бизнес-правила из ТЗ
    response_timeout_h: int = 24   # ответ на заявку
    free_cancel_h: int = 24        # отмена без последствий


settings = Settings()
