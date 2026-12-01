"""Личные сообщения. Диалог создаётся с опубликованным тренером или с тем, с кем есть общая заявка."""
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import ChatPref, Conversation, Message, Participation, TrainerProfile, User, utcnow
from ..schemas import ChatOpen, ChatOut, MessageIn, MessageOut, PinIn
from ..security import current_user
from ..workflow import notify

router = APIRouter(prefix="/chats", tags=["chat"])
MAX_PER_MINUTE = 20
ONLINE_FOR = timedelta(minutes=2)
TYPING_FOR = timedelta(seconds=5)
# Кто сейчас печатает: (chat_id, user_id) -> время последнего сигнала. Хранится в памяти процесса:
# для одного экземпляра API этого достаточно, для нескольких понадобится общий кэш (Redis).
_TYPING: dict[tuple[int, int], object] = {}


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


def _pref(db: Session, c: Conversation, user: User) -> ChatPref:
    p = db.get(ChatPref, (user.id, c.id))
    if p is None:
        p = ChatPref(user_id=user.id, conversation_id=c.id, pinned=False, cleared_upto=0)
        db.add(p)
        db.flush()
    return p


def _chat_out(db: Session, c: Conversation, user: User) -> ChatOut:
    other = db.get(User, _other(c, user))
    pref = db.get(ChatPref, (user.id, c.id))
    cleared = pref.cleared_upto if pref else 0
    last = next((m for m in db.scalars(select(Message).where(Message.conversation_id == c.id, Message.id > cleared).order_by(Message.id.desc()).limit(30)) if user.id not in (m.hidden_for or [])), None)
    unread = db.scalar(select(func.count()).select_from(Message).where(Message.conversation_id == c.id, Message.id > cleared, Message.sender_id != user.id, Message.read_at.is_(None), Message.deleted_all.is_(False)))
    now = utcnow()
    typed = _TYPING.get((c.id, other.id))
    return ChatOut(
        id=c.id, other_id=other.id, other_name=other.name or "—", last_text=last.text if last and not last.deleted_all else "", last_deleted=bool(last and last.deleted_all), last_at=last.created_at if last else None, unread=unread,
        other_last_seen_at=other.last_seen_at, other_online=bool(other.last_seen_at and now - other.last_seen_at < ONLINE_FOR),
        other_typing=bool(typed and now - typed < TYPING_FOR), pinned=bool(pref and pref.pinned), other_avatar_v=other.avatar_v or 0,
    )


@router.get("", response_model=list[ChatOut])
def list_chats(db: Session = Depends(get_db), user: User = Depends(current_user)):
    convs = db.scalars(select(Conversation).where(or_(Conversation.user_lo == user.id, Conversation.user_hi == user.id))).all()
    out = [_chat_out(db, c, user) for c in convs]
    out = [c for c in out if c.last_at is not None]  # пустые, ещё без сообщений, не показываем
    out.sort(key=lambda c: c.last_at, reverse=True)
    out.sort(key=lambda c: not c.pinned)  # закреплённые сверху, порядок внутри групп сохраняется
    return out


@router.get("/unread")
def unread_count(db: Session = Depends(get_db), user: User = Depends(current_user)):
    mine = select(Conversation.id).where(or_(Conversation.user_lo == user.id, Conversation.user_hi == user.id))
    n = db.scalar(select(func.count()).select_from(Message).where(Message.conversation_id.in_(mine), Message.sender_id != user.id, Message.read_at.is_(None), Message.deleted_all.is_(False)))
    return {"count": n}


@router.get("/{chat_id}", response_model=ChatOut)
def get_chat(chat_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    return _chat_out(db, _load(db, chat_id, user), user)


@router.get("/{chat_id}/messages", response_model=list[MessageOut])
def messages(chat_id: int, after: int | None = Query(default=None, ge=0), db: Session = Depends(get_db), user: User = Depends(current_user)):
    c = _load(db, chat_id, user)
    pref = db.get(ChatPref, (user.id, c.id))
    q = select(Message).where(Message.conversation_id == c.id, Message.id > (pref.cleared_upto if pref else 0))
    rows = db.scalars(q.where(Message.id > after).order_by(Message.id).limit(200)).all() if after is not None else list(reversed(db.scalars(q.order_by(Message.id.desc()).limit(100)).all()))
    return [m for m in rows if user.id not in (m.hidden_for or [])]


@router.delete("/{chat_id}/messages/{message_id}")
def delete_message(chat_id: int, message_id: int, for_all: bool = Query(default=False), db: Session = Depends(get_db), user: User = Depends(current_user)):
    """Удалить сообщение у себя; у всех можно только своё (текст стирается, остаётся пометка «удалено»)."""
    c = _load(db, chat_id, user)
    m = db.get(Message, message_id)
    if m is None or m.conversation_id != c.id:
        raise HTTPException(404, "Сообщение не найдено")
    if for_all:
        if m.sender_id != user.id:
            raise HTTPException(403, "У всех можно удалить только своё сообщение")
        m.deleted_all, m.text = True, ""
    else:
        m.hidden_for = [*(m.hidden_for or []), user.id]
        if m.sender_id != user.id and m.read_at is None:
            m.read_at = utcnow()
    db.commit()
    return {"ok": True}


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


@router.post("/{chat_id}/pin", response_model=ChatOut)
def pin(chat_id: int, body: PinIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    c = _load(db, chat_id, user)
    _pref(db, c, user).pinned = body.pinned
    db.commit()
    return _chat_out(db, c, user)


@router.delete("/{chat_id}")
def delete_chat(chat_id: int, for_all: bool = Query(default=False), db: Session = Depends(get_db), user: User = Depends(current_user)):
    """Удаляет переписку у меня (у собеседника остаётся, новое сообщение вернёт чат в список) или у обоих."""
    c = _load(db, chat_id, user)
    last_id = db.scalar(select(func.max(Message.id)).where(Message.conversation_id == c.id)) or 0
    for uid in ((c.user_lo, c.user_hi) if for_all else (user.id,)):
        pref = db.get(ChatPref, (uid, c.id)) or ChatPref(user_id=uid, conversation_id=c.id)
        pref.cleared_upto, pref.pinned = last_id, False
        db.add(pref)
    for m in db.scalars(select(Message).where(Message.conversation_id == c.id, Message.read_at.is_(None))):
        if for_all or m.sender_id != user.id:
            m.read_at = utcnow()
    db.commit()
    return {"ok": True}


@router.post("/{chat_id}/typing")
def typing(chat_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    c = _load(db, chat_id, user)
    _TYPING[(c.id, user.id)] = utcnow()
    return {"ok": True}


@router.post("/{chat_id}/read")
def mark_read(chat_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    c = _load(db, chat_id, user)
    now = utcnow()
    for m in db.scalars(select(Message).where(Message.conversation_id == c.id, Message.sender_id != user.id, Message.read_at.is_(None))):
        m.read_at = now
    db.commit()
    return {"ok": True}
