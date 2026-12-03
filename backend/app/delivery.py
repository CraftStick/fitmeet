"""Доставка: SMS (Twilio), e-mail (SMTP), Web Push (VAPID).

Уведомления сначала пишутся в таблицу notifications (это и есть лента в приложении),
а push и e-mail отправляет фоновый воркер (`deliver_pending`). Так сбой почты или push
не ломает запрос пользователя и доставку можно повторить.
"""
import json
import logging
import smtplib
from dataclasses import dataclass
from email.message import EmailMessage
from typing import Callable

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .models import Notification, PushSubscription, User, utcnow

log = logging.getLogger("fitmeet.delivery")
MAX_ATTEMPTS = 3

# type -> locale -> (заголовок, текст)
TEXTS: dict[str, dict[str, tuple[str, str]]] = {
    "request_new": {"ru": ("Новая заявка", "Вам прислали заявку на занятие. Ответьте за 24 часа."), "en": ("New request", "You have a new training request. Reply within 24 hours."), "de": ("Neue Anfrage", "Sie haben eine neue Trainingsanfrage. Antworten Sie innerhalb von 24 Stunden.")},
    "trainer_agreed": {"ru": ("Тренер согласен", "Тренер подтвердил время."), "en": ("Trainer agreed", "The trainer confirmed the time."), "de": ("Trainer einverstanden", "Der Trainer hat die Zeit bestätigt.")},
    "request_for_venue": {"ru": ("Заявка для площадки", "Тренер согласился. Подтвердите корт на это время."), "en": ("Request for your venue", "The trainer agreed. Please confirm the venue."), "de": ("Anfrage für Ihre Anlage", "Der Trainer hat zugesagt. Bitte bestätigen Sie die Anlage.")},
    "venue_agreed": {"ru": ("Площадка согласна", "Площадка подтвердила время."), "en": ("Venue agreed", "The venue confirmed the time."), "de": ("Anlage einverstanden", "Die Anlage hat die Zeit bestätigt.")},
    "need_final_confirm": {"ru": ("Нужно ваше подтверждение", "Все согласны. Подтвердите занятие, чтобы оно появилось в расписании."), "en": ("Your confirmation is needed", "Everyone agreed. Confirm the session to add it to your schedule."), "de": ("Ihre Bestätigung ist nötig", "Alle sind einverstanden. Bestätigen Sie die Einheit.")},
    "counter_offer": {"ru": ("Другое время", "Тренер предложил другое время."), "en": ("New time proposed", "The trainer proposed a different time."), "de": ("Neue Zeit vorgeschlagen", "Der Trainer hat eine andere Zeit vorgeschlagen.")},
    "request_declined": {"ru": ("Заявка отклонена", "К сожалению, заявку отклонили."), "en": ("Request declined", "Unfortunately the request was declined."), "de": ("Anfrage abgelehnt", "Die Anfrage wurde leider abgelehnt.")},
    "request_cancelled": {"ru": ("Заявка отменена", "Одна из сторон отменила заявку."), "en": ("Request cancelled", "One of the parties cancelled the request."), "de": ("Anfrage storniert", "Eine Partei hat die Anfrage storniert.")},
    "request_expired": {"ru": ("Заявка закрыта", "Никто не ответил за 24 часа."), "en": ("Request closed", "Nobody replied within 24 hours."), "de": ("Anfrage geschlossen", "Innerhalb von 24 Stunden gab es keine Antwort.")},
    "session_confirmed": {"ru": ("Занятие подтверждено", "Занятие появилось в вашем расписании."), "en": ("Session confirmed", "The session is in your schedule."), "de": ("Einheit bestätigt", "Die Einheit steht in Ihrem Kalender.")},
    "session_cancelled": {"ru": ("Занятие отменено", "Одну из дат занятия отменили."), "en": ("Session cancelled", "One date of the session was cancelled."), "de": ("Einheit abgesagt", "Ein Termin wurde abgesagt.")},
    "session_done": {"ru": ("Занятие проведено", "Оставьте отзыв о занятии."), "en": ("Session completed", "Please leave a review."), "de": ("Einheit abgeschlossen", "Bitte hinterlassen Sie eine Bewertung.")},
    "moderation_published": {"ru": ("Опубликовано", "Модератор опубликовал вашу запись."), "en": ("Published", "A moderator published your submission."), "de": ("Veröffentlicht", "Ein Moderator hat Ihren Beitrag veröffentlicht.")},
    "moderation_rejected": {"ru": ("Отклонено модератором", "Посмотрите причину в приложении."), "en": ("Rejected by moderator", "See the reason in the app."), "de": ("Vom Moderator abgelehnt", "Den Grund sehen Sie in der App.")},
    "chat_message": {"ru": ("Новое сообщение", "Вам написали в чате."), "en": ("New message", "You have a new chat message."), "de": ("Neue Nachricht", "Sie haben eine neue Chatnachricht.")},
    "claim_approved": {"ru": ("Вы владелец площадки", "Модератор подтвердил площадку. Укажите цену и расписание."), "en": ("You own the venue", "A moderator confirmed your venue. Add the price and schedule."), "de": ("Sie sind Betreiber", "Ein Moderator hat Ihre Anlage bestätigt. Tragen Sie Preis und Zeiten ein.")},
    "claim_rejected": {"ru": ("Заявка на площадку отклонена", "Посмотрите причину в приложении."), "en": ("Venue claim rejected", "See the reason in the app."), "de": ("Anfrage zur Anlage abgelehnt", "Den Grund sehen Sie in der App.")},
    "verified_personally": {"ru": ("Проверка пройдена", "Вам выдан значок «Проверен лично»."), "en": ("Verification passed", "You received the “Verified in person” badge."), "de": ("Prüfung bestanden", "Sie haben das Abzeichen „Persönlich geprüft“ erhalten.")},
    "payout_paid": {"ru": ("Деньги выведены", "Заявка на вывод выполнена."), "en": ("Payout sent", "Your payout request has been completed."), "de": ("Auszahlung erfolgt", "Ihre Auszahlung wurde ausgeführt.")},
    "payout_rejected": {"ru": ("Вывод отклонён", "Деньги вернулись на баланс. Причина в кошельке."), "en": ("Payout rejected", "The money is back on your balance. See the reason in the wallet."), "de": ("Auszahlung abgelehnt", "Das Geld ist wieder auf Ihrem Guthaben. Den Grund sehen Sie in der Geldbörse.")},
    "verification_rejected": {"ru": ("Проверка не пройдена", "Свяжитесь с поддержкой."), "en": ("Verification failed", "Please contact support."), "de": ("Prüfung nicht bestanden", "Bitte kontaktieren Sie den Support.")},
}


def render(type_: str, locale: str) -> tuple[str, str]:
    variants = TEXTS.get(type_)
    if not variants:
        return ("FitMeet", type_)
    return variants.get(locale) or variants["ru"]


class DeliveryError(Exception):
    pass


# ---------- отправители ----------
def send_sms(phone: str, text: str) -> None:
    if settings.twilio_sid and settings.twilio_token and settings.twilio_from:
        r = httpx.post(
            f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_sid}/Messages.json",
            data={"To": phone, "From": settings.twilio_from, "Body": text},
            auth=(settings.twilio_sid, settings.twilio_token),
            timeout=10,
        )
        if r.status_code >= 300:
            raise DeliveryError(f"Twilio {r.status_code}")
        return
    if settings.otp_dev_mode:
        log.warning("[sms:dev] %s: %s", phone, text)  # без провайдера только в dev
        return
    raise DeliveryError("SMS-провайдер не настроен")


def send_email(to: str, subject: str, body: str) -> None:
    if not settings.smtp_host:
        raise DeliveryError("SMTP не настроен")
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = settings.smtp_from or settings.smtp_user, to, subject
    msg.set_content(body)
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
        smtp.starttls()
        if settings.smtp_user:
            smtp.login(settings.smtp_user, settings.smtp_password)
        smtp.send_message(msg)


class PushGone(Exception):
    """Подписка больше не действует (браузер отозвал): её нужно удалить."""


def send_push(sub: PushSubscription, title: str, body: str, data: dict) -> None:
    if not settings.vapid_private_key:
        raise DeliveryError("VAPID не настроен")
    from pywebpush import WebPushException, webpush

    try:
        webpush(
            subscription_info={"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
            data=json.dumps({"title": title, "body": body, "data": data}),
            vapid_private_key=settings.vapid_private_key,
            vapid_claims={"sub": settings.vapid_subject},
            timeout=10,
        )
    except WebPushException as e:
        if e.response is not None and e.response.status_code in (404, 410):
            raise PushGone() from e
        raise DeliveryError(str(e)) from e


# Группы сообщений, которые пользователь включает и выключает отдельно в каждом канале (push, e-mail).
GROUPS = {
    "requests": ["request_new", "trainer_agreed", "request_for_venue", "venue_agreed", "need_final_confirm", "counter_offer", "request_declined", "request_cancelled", "request_expired"],
    "sessions": ["session_confirmed", "session_cancelled", "session_done"],
    "chat": ["chat_message"],
    "account": ["moderation_published", "moderation_rejected", "claim_approved", "claim_rejected", "verified_personally", "verification_rejected", "payout_paid", "payout_rejected"],
}
GROUP_OF = {t: g for g, types in GROUPS.items() for t in types}


def wants(user: User, channel: str, ntype: str) -> bool:
    """Канал включён и группа этого сообщения в нём не отключена."""
    if channel not in (user.notif_channels or []):
        return False
    return GROUP_OF.get(ntype) not in ((user.notif_mute or {}).get(channel) or [])


@dataclass
class Senders:
    email: Callable = send_email
    push: Callable = send_push


def deliver_pending(db: Session, senders: Senders | None = None, limit: int = 200) -> dict:
    senders = senders or Senders()
    sent = failed = 0
    rows = db.scalars(select(Notification).where(Notification.delivered_at.is_(None), Notification.attempts < MAX_ATTEMPTS).order_by(Notification.id).limit(limit)).all()
    for n in rows:
        user = db.get(User, n.user_id)
        title, body = render(n.type, user.locale)
        attempted = errors = 0
        if wants(user, "push", n.type):
            for sub in db.scalars(select(PushSubscription).where(PushSubscription.user_id == user.id)).all():
                attempted += 1
                try:
                    senders.push(sub, title, body, {"type": n.type, **n.payload})
                except PushGone:
                    db.delete(sub)
                except Exception as e:  # noqa: BLE001: сбой одного канала не должен ронять остальные
                    errors += 1
                    log.warning("push failed for notification %s: %s", n.id, e)
        if wants(user, "email", n.type) and user.email:
            attempted += 1
            try:
                senders.email(user.email, title, body)
            except Exception as e:  # noqa: BLE001
                errors += 1
                log.warning("email failed for notification %s: %s", n.id, e)
        if attempted and errors == attempted:
            n.attempts += 1  # всё упало: попробуем ещё раз позже, максимум MAX_ATTEMPTS
            failed += 1
        else:
            n.delivered_at = utcnow()  # доставлено, или слать некуда (лента в приложении остаётся)
            sent += 1
    return {"delivered": sent, "failed": failed}
