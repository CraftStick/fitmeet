"""Личные сообщения. Диалог создаётся с опубликованным тренером или с тем, с кем есть общая заявка."""
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Conversation, Message, Participation, TrainerProfile, User, utcnow
from ..schemas import ChatOpen, ChatOut, MessageIn, MessageOut
from ..security import current_user
from ..workflow import notify

router = APIRouter(prefix="/chats", tags=["chat"])
MAX_PER_MINUTE = 20


def _pair(a: int, b: int) -> tuple[int, int]:
    return (a, b) if a < b else (b, a)


def _shared_request(db: Session, a: int, b: int) -> bool:
    mine = select(Participation.request_id).where(Participation.user_id == a)
    return db.scalar(select(Participation.id).where(Participation.user_id == b, Participation.request_id.in_(mine)).limit(1)) is not None


def _load(db: Session, chat_id: int, user: User) -> Conversation:
    c = db.get(Conversation, chat_id)
    if c is None or user.id not in (c.user_lo, c.user_hi):
        raise HTTPException(404, "Чат не найден")  # чужие диалоги не раскрываем
    return c


def _other(c: Conversation, user: User) -> int:
    return c.user_hi if c.user_lo == user.id else c.user_lo


@router.post("", response_model=ChatOut)
def open_chat(body: ChatOpen, db: Session = Depends(get_db), user: User = Depends(current_user)):
    if body.user_id == user.id:
        raise HTTPException(422, "Нельзя написать самому себе")
    other = db.get(User, body.user_id)
    if other is None:
        raise HTTPException(404, "Пользователь не найден")
    lo, hi = _pair(user.id, other.id)
    c = db.scalar(select(Conversation).where(Conversation.user_lo == lo, Conversation.user_hi == hi))
    if c is None:
        trainer = db.get(TrainerProfile, other.id)
        if not ((trainer is not None and trainer.moderation_status == "published") or _shared_request(db, user.id, other.id)):
            raise HTTPException(403, "Написать можно тренеру или участнику вашей заявки")
        c = Conversation(user_lo=lo, user_hi=hi)
        db.add(c)
        db.commit()
    return _chat_out(db, c, user)


def _chat_out(db: Session, c: Conversation, user: User) -> ChatOut:
    other = db.get(User, _other(c, user))
    last = db.scalar(select(Message).where(Message.conversation_id == c.id).order_by(Message.id.desc()).limit(1))
    unread = db.scalar(select(func.count()).select_from(Message).where(Message.conversation_id == c.id, Message.sender_id != user.id, Message.read_at.is_(None)))
    return ChatOut(id=c.id, other_id=other.id, other_name=other.name or "—", last_text=last.text if last else "", last_at=last.created_at if last else None, unread=unread)


@router.get("", response_model=list[ChatOut])
def list_chats(db: Session = Depends(get_db), user: User = Depends(current_user)):
    convs = db.scalars(select(Conversation).where(or_(Conversation.user_lo == user.id, Conversation.user_hi == user.id))).all()
    out = [_chat_out(db, c, user) for c in convs]
    out = [c for c in out if c.last_at is not None]  # пустые, ещё без сообщений, не показываем
    out.sort(key=lambda c: c.last_at, reverse=True)
    return out


@router.get("/unread")
def unread_count(db: Session = Depends(get_db), user: User = Depends(current_user)):
    mine = select(Conversation.id).where(or_(Conversation.user_lo == user.id, Conversation.user_hi == user.id))
    n = db.scalar(select(func.count()).select_from(Message).where(Message.conversation_id.in_(mine), Message.sender_id != user.id, Message.read_at.is_(None)))
    return {"count": n}


@router.get("/{chat_id}", response_model=ChatOut)
def get_chat(chat_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    return _chat_out(db, _load(db, chat_id, user), user)


@router.get("/{chat_id}/messages", response_model=list[MessageOut])
def messages(chat_id: int, after: int | None = Query(default=None, ge=0), db: Session = Depends(get_db), user: User = Depends(current_user)):
    c = _load(db, chat_id, user)
    q = select(Message).where(Message.conversation_id == c.id)
    if after is not None:
        return db.scalars(q.where(Message.id > after).order_by(Message.id).limit(200)).all()
    rows = db.scalars(q.order_by(Message.id.desc()).limit(100)).all()
    return list(reversed(rows))


@router.post("/{chat_id}/messages", response_model=MessageOut, status_code=201)
def send(chat_id: int, body: MessageIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    c = _load(db, chat_id, user)
    recent = db.scalar(select(func.count()).select_from(Message).where(Message.sender_id == user.id, Message.created_at > utcnow() - timedelta(minutes=1)))
    if recent >= MAX_PER_MINUTE:
        raise HTTPException(429, "Слишком много сообщений. Подождите минуту")
    other_id = _other(c, user)
    # Уведомляем только о первом непрочитанном сообщении, чтобы не засыпать собеседника push-ами.
    had_unread = db.scalar(select(Message.id).where(Message.conversation_id == c.id, Message.sender_id == user.id, Message.read_at.is_(None)).limit(1)) is not None
    m = Message(conversation_id=c.id, sender_id=user.id, text=body.text)
    db.add(m)
    if not had_unread:
        notify(db, other_id, "chat_message", chat_id=c.id, sender_id=user.id, sender_name=user.name)
    db.commit()
    return m


@router.post("/{chat_id}/read")
def mark_read(chat_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    c = _load(db, chat_id, user)
    now = utcnow()
    for m in db.scalars(select(Message).where(Message.conversation_id == c.id, Message.sender_id != user.id, Message.read_at.is_(None))):
        m.read_at = now
    db.commit()
    return {"ok": True}
