from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


def to_utc_naive(dt: datetime) -> datetime:
    """Клиент шлёт ISO-время с часовым поясом; в базе храним naive UTC."""
    if dt.tzinfo is None:
        return dt
    return dt.astimezone(timezone.utc).replace(tzinfo=None)


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- auth ----------
class OtpRequest(BaseModel):
    phone: str


class OtpRequestOut(BaseModel):
    sent: bool = True
    dev_code: str | None = None  # только при OTP_DEV_MODE=1


class OtpVerify(BaseModel):
    phone: str
    code: str = Field(min_length=4, max_length=4)


class Tokens(BaseModel):
    access_token: str
    refresh_token: str
    is_new_user: bool = False


class RefreshIn(BaseModel):
    refresh_token: str


# ---------- me ----------
class MeOut(ORM):
    id: int
    phone: str
    name: str
    roles: list[str]
    home_label: str
    locale: str
    email: str | None = None
    notif_channels: list[str]
    notif_mute: dict[str, list[str]] = {}
    is_admin: bool
    gender: str | None = None
    level: str | None = None
    avatar_v: int = 0  # 0 — фото нет


class MePatch(BaseModel):
    @field_validator("name", "home_label", "locale", "notif_channels", "notif_mute")
    @classmethod
    def require_value(cls, value):
        if value is None:
            raise ValueError("Укажите значение")
        return value

    name: str | None = Field(default=None, max_length=120)
    home_lat: float | None = Field(default=None, ge=-90, le=90)
    home_lon: float | None = Field(default=None, ge=-180, le=180)
    home_label: str | None = Field(default=None, max_length=160)
    locale: Literal["ru", "en", "de"] | None = None
    email: str | None = Field(default=None, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=160)
    notif_channels: list[Literal["push", "email"]] | None = None
    notif_mute: dict[Literal["push", "email"], list[Literal["requests", "sessions", "chat", "account"]]] | None = None
    gender: Literal["female", "male"] | None = None
    level: Literal["beginner", "intermediate", "advanced"] | None = None


class RoleIn(BaseModel):
    role: Literal["trainer", "venue"]


# ---------- trainers ----------
def check_tz(v: str) -> str:
    from zoneinfo import ZoneInfo

    try:
        ZoneInfo(v)
    except Exception:
        raise ValueError("Неизвестный часовой пояс")
    return v


class TrainerIn(BaseModel):
    bio: str = Field(default="", max_length=1000)
    experience_months: int = Field(default=0, ge=0, le=840)  # 0 = менее 3 мес
    tz: str | None = Field(default=None, max_length=40)  # пояс расписания; не прислан — остаётся прежний

    @field_validator("tz")
    @classmethod
    def _tz(cls, v: str | None) -> str | None:
        return None if v is None else check_tz(v)
    price_cents: int = Field(ge=0, le=1_000_000)
    currency: Literal["EUR"] = "EUR"
    radius_km: int = Field(default=5, ge=1, le=100)
    sports: list[str] = Field(min_length=1, max_length=10)
    base_lat: float = Field(ge=-90, le=90)
    base_lon: float = Field(ge=-180, le=180)
    places: list[Literal["indoor", "outdoor"]] = Field(default=["indoor", "outdoor"], min_length=1)
    client_gender: Literal["any", "female", "male"] = "any"
    levels: list[Literal["beginner", "intermediate", "advanced"]] = Field(default=["beginner", "intermediate", "advanced"], min_length=1)


class TrainerOut(BaseModel):
    id: int
    name: str
    sports: list[str]
    price_cents: int
    currency: str
    radius_km: int
    bio: str
    experience_years: int
    experience_months: int = 0
    verified_personally: bool
    moderation_status: str = "published"
    places: list[str] = ["indoor", "outdoor"]
    client_gender: str = "any"
    levels: list[str] = ["beginner", "intermediate", "advanced"]
    distance_km: float | None = None
    avatar_v: int = 0
    rating: float | None = None  # средняя оценка по опубликованным отзывам
    reviews_count: int = 0


# ---------- venues ----------
class VenueIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    type: Literal["paid", "fitness_center", "free_outdoor"]
    address: str = Field(default="", max_length=255)
    indoor: bool = False  # для fitness_center всегда True, для free_outdoor всегда False
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    price_cents: int = Field(default=0, ge=0, le=1_000_000)
    currency: Literal["EUR"] = "EUR"
    hours: str = Field(default="", max_length=80)
    tz: str = Field(default="Europe/Berlin", max_length=40)
    sports: list[str] = Field(min_length=1, max_length=10)

    @model_validator(mode="after")
    def _indoor(self):
        if self.type == "fitness_center":
            self.indoor = True
        elif self.type == "free_outdoor":
            self.indoor = False
        return self

    @field_validator("tz")
    @classmethod
    def _tz(cls, v: str) -> str:
        return check_tz(v)


class VenueOut(ORM):
    id: int
    name: str
    type: str
    address: str
    indoor: bool = False
    lat: float
    lon: float
    price_cents: int
    currency: str
    hours: str
    tz: str
    sports: list[str]
    verified_personally: bool
    moderation_status: str
    reject_reason: str = ""
    source: str = "user"  # user|osm
    price_known: bool = True
    has_owner: bool = False
    distance_km: float | None = None
    rating: float | None = None  # средняя оценка по опубликованным отзывам о месте
    reviews_count: int = 0
    photo_v: int = 0  # 0 — фото нет


# ---------- availability ----------
class SlotIn(BaseModel):
    weekday: int = Field(ge=0, le=6)
    start_min: int = Field(ge=0, le=1439)
    end_min: int = Field(ge=1, le=1440)


class SlotOut(ORM):
    weekday: int
    start_min: int
    end_min: int


# ---------- requests ----------
class RequestIn(BaseModel):
    trainer_id: int
    venue_id: int | None = None
    sport: str
    start_at: datetime
    duration_min: int = Field(default=60, ge=30, le=240)
    weeks: int = Field(default=1, ge=1, le=26)  # 1 = разовое занятие, >1 = серия раз в неделю
    level: Literal["beginner", "intermediate", "advanced"] | None = None  # уровень спортсмена; по умолчанию из профиля


class DecisionIn(BaseModel):
    decision: Literal["agree", "decline", "counter"]
    proposed_start_at: datetime | None = None
    comment: str = Field(default="", max_length=300)


class ParticipationOut(ORM):
    party: str
    user_id: int | None
    decision: str
    comment: str


class InstanceOut(ORM):
    id: int
    starts_at: datetime
    status: str
    late_cancel: bool
    reviewed: bool = False


class RequestOut(ORM):
    id: int
    athlete_id: int
    trainer_id: int
    venue_id: int | None
    sport: str
    start_at: datetime
    duration_min: int
    weeks: int
    status: str
    proposed_start_at: datetime | None
    trainer_price_cents: int
    venue_price_cents: int
    currency: str
    athlete_name: str = ""
    trainer_name: str = ""
    venue_name: str = ""
    participations: list[ParticipationOut] = []
    instances: list[InstanceOut] = []


class ScheduleItem(BaseModel):
    reviewed: bool = False
    instance_id: int
    request_id: int
    starts_at: datetime
    duration_min: int
    status: str
    sport: str
    trainer_id: int
    venue_id: int | None
    my_party: str
    athlete_name: str = ""
    trainer_name: str = ""
    venue_name: str = ""


# ---------- reviews, notifications ----------
class ReviewIn(BaseModel):
    instance_id: int
    stars: int = Field(ge=1, le=5)
    tags: list[str] = Field(default_factory=list, max_length=6)
    text: str = Field(default="", max_length=1000)


class PayoutIn(BaseModel):
    amount_cents: int = Field(gt=0, le=10_000_000)
    method: Literal["card", "bank"]
    last4: str = Field(pattern=r"^[0-9]{4}$")  # только последние цифры: полные реквизиты в демо не нужны


class PayoutOut(ORM):
    id: int
    amount_cents: int
    currency: str
    method: str
    last4: str
    status: str
    reject_reason: str = ""
    created_at: datetime


class VenueReviewIn(BaseModel):
    stars: int = Field(ge=1, le=5)
    tags: list[str] = Field(default_factory=list, max_length=6)
    text: str = Field(default="", max_length=1000)


class ReviewOut(ORM):
    id: int
    stars: int
    tags: list[str]
    text: str
    created_at: datetime


class NotificationOut(ORM):
    id: int
    type: str
    payload: dict
    created_at: datetime
    read_at: datetime | None


class ReadIn(BaseModel):
    ids: list[int] | None = None  # None = все


# ---------- admin ----------
class ModerationIn(BaseModel):
    action: Literal["publish", "reject"]
    reason: str = Field(default="", max_length=160)


class VisitIn(BaseModel):
    target_type: Literal["trainer", "venue"]
    target_id: int
    courier_partner: str = Field(min_length=2, max_length=120)


class VisitResultIn(BaseModel):
    result: Literal["done", "rejected"]


class VisitOut(ORM):
    id: int
    target_type: str
    target_id: int
    courier_partner: str
    status: str


class PushKeys(BaseModel):
    p256dh: str = Field(max_length=200)
    auth: str = Field(max_length=100)


class PushSubscriptionIn(BaseModel):
    endpoint: str = Field(max_length=600, pattern=r"^https://")
    keys: PushKeys


class ClaimIn(BaseModel):
    note: str = Field(default="", max_length=300)


# ---------- chat ----------
class ChatOpen(BaseModel):
    user_id: int


class MessageIn(BaseModel):
    text: str = Field(min_length=1, max_length=1000)

    @field_validator("text")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Пустое сообщение")
        return v


class MessageOut(ORM):
    id: int
    sender_id: int
    text: str
    created_at: datetime
    deleted_all: bool = False


class PinIn(BaseModel):
    pinned: bool


class ChatOut(BaseModel):
    id: int
    other_id: int
    other_name: str
    last_text: str = ""
    last_at: datetime | None = None
    unread: int = 0
    other_last_seen_at: datetime | None = None
    other_online: bool = False
    other_typing: bool = False
    pinned: bool = False
    last_deleted: bool = False
    other_avatar_v: int = 0
