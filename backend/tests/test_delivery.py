from app.config import settings
from app.delivery import MAX_ATTEMPTS, PushGone, Senders, deliver_pending
from app.models import Notification, PushSubscription

from .conftest import Api, next_tuesday_utc, setup_world

SUB = {"endpoint": "https://push.example.com/abc", "keys": {"p256dh": "k" * 20, "auth": "a" * 10}}


def make_request(w):
    return w.athlete.post("/requests", {"trainer_id": w.trainer.me["id"], "venue_id": w.venue["id"], "sport": "tennis", "start_at": next_tuesday_utc().isoformat()})


def test_push_and_email_are_sent_in_user_language_once(env):
    w = setup_world(env)
    w.trainer.c.patch("/api/v1/me", json={"locale": "de", "email": "anna@example.com", "notif_channels": ["push", "email"]}, headers=w.trainer.h)
    assert w.trainer.post("/me/push-subscription", SUB).status_code == 201
    assert make_request(w).status_code == 201

    pushes, mails = [], []
    senders = Senders(email=lambda to, subj, body: mails.append((to, subj)), push=lambda sub, title, body, data: pushes.append((sub.endpoint, title, data["type"])))
    with env.Session() as db:
        res = deliver_pending(db, senders)
        db.commit()
    # у тренера есть ещё уведомление «опубликовано» из подготовки теста; проверяем именно заявку
    assert ("https://push.example.com/abc", "Neue Anfrage", "request_new") in pushes
    assert ("anna@example.com", "Neue Anfrage") in mails
    assert ("https://push.example.com/abc", "Veröffentlicht", "moderation_published") in pushes
    assert res["failed"] == 0

    before = (len(pushes), len(mails))
    with env.Session() as db:  # повторный проход ничего не шлёт
        deliver_pending(db, senders)
        db.commit()
    assert (len(pushes), len(mails)) == before


def test_user_without_channels_still_marked_delivered_and_feed_remains(env):
    w = setup_world(env)
    w.trainer.c.patch("/api/v1/me", json={"notif_channels": []}, headers=w.trainer.h)
    make_request(w)
    with env.Session() as db:
        deliver_pending(db, Senders(email=lambda *a: 1 / 0, push=lambda *a: 1 / 0))
        db.commit()
        assert db.query(Notification).filter(Notification.delivered_at.is_(None)).count() == 0
    assert any(n["type"] == "request_new" for n in w.trainer.get("/notifications").json())  # лента в приложении на месте


def test_failed_delivery_is_retried_then_given_up(env):
    w = setup_world(env)
    w.trainer.c.patch("/api/v1/me", json={"email": "anna@example.com", "notif_channels": ["email"]}, headers=w.trainer.h)
    make_request(w)

    def boom(*a):
        raise RuntimeError("smtp down")

    for i in range(MAX_ATTEMPTS + 2):
        with env.Session() as db:
            deliver_pending(db, Senders(email=boom))
            db.commit()
    with env.Session() as db:
        n = db.query(Notification).filter(Notification.user_id == w.trainer.me["id"], Notification.type == "request_new").one()
        assert n.delivered_at is None and n.attempts == MAX_ATTEMPTS  # дальше не пытаемся бесконечно

    sent = []
    with env.Session() as db:  # после сбоя почта ожила, но лимит попыток исчерпан
        deliver_pending(db, Senders(email=lambda *a: sent.append(a)))
    assert sent == []


def test_one_channel_failing_does_not_block_the_other(env):
    w = setup_world(env)
    w.trainer.c.patch("/api/v1/me", json={"email": "anna@example.com", "notif_channels": ["push", "email"]}, headers=w.trainer.h)
    w.trainer.post("/me/push-subscription", SUB)
    make_request(w)
    mails = []

    def bad_push(*a):
        raise RuntimeError("fcm down")

    with env.Session() as db:
        deliver_pending(db, Senders(email=lambda *a: mails.append(a), push=bad_push))
        db.commit()
        n = db.query(Notification).filter(Notification.user_id == w.trainer.me["id"], Notification.type == "request_new").one()
        assert n.delivered_at is not None  # письмо ушло, значит доставлено
    assert any(subject == "Новая заявка" for _, subject in (m[:2] for m in mails))


def test_revoked_push_subscription_is_deleted(env):
    w = setup_world(env)
    w.trainer.post("/me/push-subscription", SUB)
    make_request(w)

    def gone(*a):
        raise PushGone()

    with env.Session() as db:
        deliver_pending(db, Senders(push=gone))
        db.commit()
        assert db.query(PushSubscription).count() == 0


def test_push_subscription_endpoints(env):
    w = setup_world(env)
    assert w.athlete.post("/me/push-subscription", {**SUB, "endpoint": "http://insecure.example.com/x"}).status_code == 422
    assert w.athlete.post("/me/push-subscription", SUB).status_code == 201
    assert w.trainer.post("/me/push-subscription", SUB).status_code == 201  # тот же браузер, другой пользователь: подписка переходит
    with env.Session() as db:
        assert [s.user_id for s in db.query(PushSubscription).all()] == [w.trainer.me["id"]]
    assert env.client.delete("/api/v1/me/push-subscription", params={"endpoint": SUB["endpoint"]}, headers=w.athlete.h).status_code == 200
    with env.Session() as db:
        assert db.query(PushSubscription).count() == 1  # чужую подписку удалить нельзя
    assert env.client.get("/api/v1/push/public-key").status_code == 200


def test_telegram_channel_is_not_supported(env):
    w = setup_world(env)
    r = w.athlete.c.patch("/api/v1/me", json={"notif_channels": ["telegram"]}, headers=w.athlete.h)
    assert r.status_code == 422


def test_sms_failure_in_production_returns_503_and_hides_code(env, monkeypatch):
    monkeypatch.setattr(settings, "otp_dev_mode", False)
    r = env.client.post("/api/v1/auth/otp/request", json={"phone": "+491516666666"})
    assert r.status_code == 503 and "dev_code" not in r.text


def test_admin_maintenance_runs_delivery(env):
    w = setup_world(env)
    r = w.admin.post("/admin/maintenance/run")
    assert r.status_code == 200 and {"expired", "done", "delivered", "failed"} <= set(r.json())


def test_muted_group_is_not_sent_in_that_channel_but_stays_in_feed(env):
    from app.delivery import GROUP_OF, TEXTS

    assert set(TEXTS) <= set(GROUP_OF)  # у каждого типа сообщения есть группа
    w = setup_world(env)
    r = w.trainer.c.patch("/api/v1/me", json={"email": "anna@example.com", "notif_channels": ["push", "email"], "notif_mute": {"email": ["requests"]}}, headers=w.trainer.h)
    assert r.status_code == 200 and r.json()["notif_mute"] == {"email": ["requests"]}
    assert w.trainer.post("/me/push-subscription", SUB).status_code == 201
    assert make_request(w).status_code == 201
    pushes, mails = [], []
    senders = Senders(email=lambda to, subj, body: mails.append(subj), push=lambda sub, title, body, data: pushes.append(data["type"]))
    with env.Session() as db:
        deliver_pending(db, senders)
        db.commit()
    assert "request_new" in pushes  # push по заявкам не отключали
    assert "Новая заявка" not in mails and not any("заявк" in m.lower() for m in mails)  # письма о заявках отключены
    assert any(n["type"] == "request_new" for n in w.trainer.get("/notifications").json())  # в ленте приложения осталось
    assert w.trainer.c.patch("/api/v1/me", json={"notif_mute": {"sms": ["chat"]}}, headers=w.trainer.h).status_code == 422
