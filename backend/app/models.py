"""Модель данных. Все даты хранятся как наивное UTC-время."""
from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, false, true, DateTime, Float, ForeignKey, Integer, LargeBinary, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    phone: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120), default="")
    roles: Mapped[list] = mapped_column(JSON, default=lambda: ["athlete"])
    # Домашняя точка поиска. Другим пользователям не показывается.
    home_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    home_lon: Mapped[float | None] = mapped_column(Float, nullable=True)
    home_label: Mapped[str] = mapped_column(String(160), default="")
    locale: Mapped[str] = mapped_column(String(5), default="ru")
    email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    notif_channels: Mapped[list] = mapped_column(JSON, default=lambda: ["push"])
    # Какие группы сообщений отключены в каждом канале: {"push": ["chat"], "email": [...]}. В ленте приложения видно всё.
    notif_mute: Mapped[dict] = mapped_column(JSON, default=dict, server_default="{}")
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    # Необязательные данные спортсмена: нужны, если тренер занимается только с определённым полом или уровнем.
    gender: Mapped[str | None] = mapped_column(String(10), nullable=True)  # female|male
    level: Mapped[str | None] = mapped_column(String(12), nullable=True)  # beginner|intermediate|advanced
    avatar: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True, deferred=True)  # своё фото, уже уменьшенное на клиенте
    avatar_mime: Mapped[str] = mapped_column(String(20), default="", server_default="")
    avatar_v: Mapped[int] = mapped_column(Integer, default=0, server_default="0")  # версия: меняется при смене фото, сбрасывает кэш
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)  # для статуса «в сети» в чате
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class OtpCode(Base):
    __tablename__ = "otp_codes"
    id: Mapped[int] = mapped_column(primary_key=True)
    phone: Mapped[str] = mapped_column(String(20), index=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    used: Mapped[bool] = mapped_column(Boolean, default=False)


class TrainerProfile(Base):
    __tablename__ = "trainer_profiles"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    bio: Mapped[str] = mapped_column(Text, default="")
    experience_years: Mapped[int] = mapped_column(Integer, default=0)  # = experience_months // 12
    tz: Mapped[str] = mapped_column(String(40), default="Europe/Berlin", server_default="Europe/Berlin")  # пояс, в котором задано расписание тренера
    experience_months: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    price_cents: Mapped[int] = mapped_column(Integer, default=0)
    currency: Mapped[str] = mapped_column(String(3), default="EUR")
    radius_km: Mapped[int] = mapped_column(Integer, default=5)
    sports: Mapped[list] = mapped_column(JSON, default=list)
    # Район работы (округлённая точка), не домашний адрес.
    base_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    base_lon: Mapped[float | None] = mapped_column(Float, nullable=True)
    moderation_status: Mapped[str] = mapped_column(String(12), default="pending", index=True)  # pending|published|rejected
    verified_personally: Mapped[bool] = mapped_column(Boolean, default=False)
    # С кем и где тренер занимается.
    places: Mapped[list] = mapped_column(JSON, default=lambda: ["indoor", "outdoor"])  # indoor (зал) | outdoor (улица)
    client_gender: Mapped[str] = mapped_column(String(8), default="any", server_default="any")  # any|female|male
    levels: Mapped[list] = mapped_column(JSON, default=lambda: ["beginner", "intermediate", "advanced"])  # с нуля | продолжающий | опытный
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Venue(Base):
    __tablename__ = "venues"
    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    submitted_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)  # None у импортированных из OSM
    source: Mapped[str] = mapped_column(String(10), default="user", server_default="user")  # user|osm
    osm_id: Mapped[str | None] = mapped_column(String(32), unique=True, nullable=True)  # node/123, way/456
    price_known: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())  # False: цену ещё не указал владелец
    name: Mapped[str] = mapped_column(String(160))
    type: Mapped[str] = mapped_column(String(20))  # paid|fitness_center|free_outdoor
    address: Mapped[str] = mapped_column(String(255), default="")
    indoor: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())  # в помещении (зал) или на открытом воздухе
    lat: Mapped[float] = mapped_column(Float)
    lon: Mapped[float] = mapped_column(Float)
    price_cents: Mapped[int] = mapped_column(Integer, default=0)
    currency: Mapped[str] = mapped_column(String(3), default="EUR")
    hours: Mapped[str] = mapped_column(String(80), default="")
    tz: Mapped[str] = mapped_column(String(40), default="Europe/Berlin")
    sports: Mapped[list] = mapped_column(JSON, default=list)
    moderation_status: Mapped[str] = mapped_column(String(12), default="pending", index=True)
    verified_personally: Mapped[bool] = mapped_column(Boolean, default=False)
    reject_reason: Mapped[str] = mapped_column(String(160), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    photo: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True, deferred=True)  # фото площадки, уже уменьшенное на клиенте
    photo_mime: Mapped[str] = mapped_column(String(20), default="", server_default="")
    photo_v: Mapped[int] = mapped_column(Integer, default=0, server_default="0")  # версия: меняется при смене фото, сбрасывает кэш


class Availability(Base):
    """Недельный слот доступности тренера или площадки (локальное время площадки)."""
    __tablename__ = "availability"
    id: Mapped[int] = mapped_column(primary_key=True)
    owner_type: Mapped[str] = mapped_column(String(10))  # trainer|venue
    owner_id: Mapped[int] = mapped_column(Integer, index=True)
    weekday: Mapped[int] = mapped_column(Integer)  # 0 = понедельник
    start_min: Mapped[int] = mapped_column(Integer)
    end_min: Mapped[int] = mapped_column(Integer)


class SessionRequest(Base):
    __tablename__ = "session_requests"
    id: Mapped[int] = mapped_column(primary_key=True)
    athlete_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    trainer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    venue_id: Mapped[int | None] = mapped_column(ForeignKey("venues.id"), nullable=True)
    sport: Mapped[str] = mapped_column(String(40))
    start_at: Mapped[datetime] = mapped_column(DateTime)
    duration_min: Mapped[int] = mapped_column(Integer, default=60)
    weeks: Mapped[int] = mapped_column(Integer, default=1)  # 1 = разовое занятие
    status: Mapped[str] = mapped_column(String(16), default="sent", index=True)
    proposed_start_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    trainer_price_cents: Mapped[int] = mapped_column(Integer, default=0)
    venue_price_cents: Mapped[int] = mapped_column(Integer, default=0)
    currency: Mapped[str] = mapped_column(String(3), default="EUR")
    last_activity_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Participation(Base):
    __tablename__ = "participations"
    __table_args__ = (UniqueConstraint("request_id", "party"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("session_requests.id"), index=True)
    party: Mapped[str] = mapped_column(String(10))  # athlete|trainer|venue
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    decision: Mapped[str] = mapped_column(String(10), default="pending")  # pending|agreed|declined|countered
    comment: Mapped[str] = mapped_column(String(300), default="")
    decided_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class SessionInstance(Base):
    """Одна дата занятия. У серии из 8 занятий их 8, каждую можно отменить отдельно."""
    __tablename__ = "session_instances"
    id: Mapped[int] = mapped_column(primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("session_requests.id"), index=True)
    starts_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    status: Mapped[str] = mapped_column(String(10), default="confirmed")  # confirmed|cancelled|done
    cancelled_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    late_cancel: Mapped[bool] = mapped_column(Boolean, default=False)


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    type: Mapped[str] = mapped_column(String(40))
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    read_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    # Исходящая очередь: доставка push и e-mail выполняется фоновым воркером.
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)


class Review(Base):
    __tablename__ = "reviews"
    id: Mapped[int] = mapped_column(primary_key=True)
    instance_id: Mapped[int] = mapped_column(ForeignKey("session_instances.id"), unique=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    trainer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    venue_id: Mapped[int | None] = mapped_column(ForeignKey("venues.id"), nullable=True)
    stars: Mapped[int] = mapped_column(Integer)
    tags: Mapped[list] = mapped_column(JSON, default=list)
    text: Mapped[str] = mapped_column(Text, default="")
    moderation_status: Mapped[str] = mapped_column(String(12), default="pending", index=True)
    reject_reason: Mapped[str] = mapped_column(String(160), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class VenueReview(Base):
    """Отзыв о месте. Не привязан к занятию: на бесплатную площадку ходят и без тренера. Один на человека и место."""
    __tablename__ = "venue_reviews"
    __table_args__ = (UniqueConstraint("venue_id", "author_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    venue_id: Mapped[int] = mapped_column(ForeignKey("venues.id"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    stars: Mapped[int] = mapped_column(Integer)
    tags: Mapped[list] = mapped_column(JSON, default=list)
    text: Mapped[str] = mapped_column(Text, default="")
    moderation_status: Mapped[str] = mapped_column(String(12), default="pending", index=True)
    reject_reason: Mapped[str] = mapped_column(String(160), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Payout(Base):
    """Вывод средств из кошелька. Деньги имитируются: полные номера карт и счетов не принимаются и не хранятся."""
    __tablename__ = "payouts"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    amount_cents: Mapped[int] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(String(3), default="EUR")
    method: Mapped[str] = mapped_column(String(8))  # card|bank
    last4: Mapped[str] = mapped_column(String(4))  # только чтобы человек узнал, куда выводил
    status: Mapped[str] = mapped_column(String(12), default="processing", index=True)  # processing|paid|rejected
    reject_reason: Mapped[str] = mapped_column(String(160), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    processed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class VerificationVisit(Base):
    """Очная проверка: курьер-партнёр выезжает к тренеру или площадке."""
    __tablename__ = "verification_visits"
    id: Mapped[int] = mapped_column(primary_key=True)
    target_type: Mapped[str] = mapped_column(String(10))  # trainer|venue
    target_id: Mapped[int] = mapped_column(Integer)
    courier_partner: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(10), default="assigned")  # assigned|done|rejected
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    done_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class AuditLog(Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(primary_key=True)
    actor_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    action: Mapped[str] = mapped_column(String(60))
    target: Mapped[str] = mapped_column(String(60), default="")
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class PushSubscription(Base):
    """Подписка браузера на Web Push (Service Worker)."""
    __tablename__ = "push_subscriptions"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    endpoint: Mapped[str] = mapped_column(String(600), unique=True)
    p256dh: Mapped[str] = mapped_column(String(200))
    auth: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class OsmTile(Base):
    """Квадрат карты, для которого мы уже загрузили площадки из OpenStreetMap."""
    __tablename__ = "osm_tiles"
    key: Mapped[str] = mapped_column(String(24), primary_key=True)
    fetched_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    count: Mapped[int] = mapped_column(Integer, default=0)


class VenueClaim(Base):
    """Заявка «это моя площадка» на объект, импортированный из OSM."""
    __tablename__ = "venue_claims"
    id: Mapped[int] = mapped_column(primary_key=True)
    venue_id: Mapped[int] = mapped_column(ForeignKey("venues.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    note: Mapped[str] = mapped_column(String(300), default="")
    status: Mapped[str] = mapped_column(String(10), default="pending", index=True)  # pending|approved|rejected
    reject_reason: Mapped[str] = mapped_column(String(160), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Conversation(Base):
    """Личная переписка двух пользователей (user_lo < user_hi)."""
    __tablename__ = "conversations"
    __table_args__ = (UniqueConstraint("user_lo", "user_hi"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_lo: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    user_hi: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class ChatPref(Base):
    """Личные настройки чата у одного участника: закрепление и «удалено у меня» (сообщения до cleared_upto скрыты)."""
    __tablename__ = "chat_prefs"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id"), primary_key=True)
    pinned: Mapped[bool] = mapped_column(Boolean, default=False)
    cleared_upto: Mapped[int] = mapped_column(Integer, default=0)


class Message(Base):
    __tablename__ = "messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id"), index=True)
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    text: Mapped[str] = mapped_column(String(1000))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    read_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    deleted_all: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")  # удалено у всех: текст стёрт
    hidden_for: Mapped[list] = mapped_column(JSON, default=list, server_default="[]")  # кто удалил у себя


class RevokedSession(Base):
    __tablename__ = "revoked_sessions"
    sid: Mapped[str] = mapped_column(String(64), primary_key=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime, index=True)
