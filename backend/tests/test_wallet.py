from datetime import timedelta

from app.models import SessionInstance, utcnow
from tests.conftest import next_tuesday_utc, setup_world


def _confirmed(w, weeks=1, hour=18):
    body = {"trainer_id": w.trainer.me["id"], "venue_id": w.venue["id"], "sport": "tennis", "start_at": next_tuesday_utc(hour).isoformat(), "duration_min": 60, "weeks": weeks}
    rid = w.athlete.post("/requests", body).json()["id"]
    for who in (w.trainer, w.owner, w.athlete):
        assert who.post(f"/requests/{rid}/decision", {"decision": "agree"}).status_code == 200
    return rid


def _pass_first(env, rid):
    with env.Session() as db:
        inst = db.query(SessionInstance).filter_by(request_id=rid).order_by(SessionInstance.starts_at).first()
        inst.starts_at = utcnow() - timedelta(days=2)
        db.commit()


def test_money_becomes_available_after_the_session(env):
    w = setup_world(env)
    rid = _confirmed(w, weeks=2)
    before = w.trainer.get("/wallet").json()["earnings"]
    assert (before["available_cents"], before["upcoming_cents"]) == (0, 8000)
    _pass_first(env, rid)
    trainer = w.trainer.get("/wallet").json()["earnings"]
    assert (trainer["available_cents"], trainer["upcoming_cents"]) == (4000, 4000)
    assert w.owner.get("/wallet").json()["earnings"]["available_cents"] == 1200
    athlete = w.athlete.get("/wallet").json()
    assert athlete["earnings"] is None
    assert (athlete["payments"]["paid_cents"], athlete["payments"]["upcoming_cents"]) == (5200, 5200)


def test_payout_flow(env):
    w = setup_world(env)
    _pass_first(env, _confirmed(w))
    ask = lambda who, cents, **kw: who.post("/wallet/payouts", {"amount_cents": cents, "method": "card", "last4": "1234", **kw})  # noqa: E731
    assert ask(w.athlete, 1000).status_code == 403
    assert ask(w.trainer, 500).status_code == 422  # меньше минимума
    assert ask(w.trainer, 4001).status_code == 409
    assert ask(w.trainer, 4000, last4="4111111111111111").status_code == 422  # полный номер не принимаем
    first = ask(w.trainer, 3000).json()
    assert ask(w.trainer, 3000).status_code == 409  # сумма уже зарезервирована
    assert w.athlete.post(f"/admin/moderation/payouts/{first['id']}", {"action": "publish"}).status_code == 403

    assert w.admin.get("/admin/queue/payouts").json()[0]["amount_cents"] == 3000
    assert w.admin.post(f"/admin/moderation/payouts/{first['id']}", {"action": "reject", "reason": "проверка"}).status_code == 200
    assert w.trainer.get("/wallet").json()["earnings"]["available_cents"] == 4000  # вернулось на баланс

    second = ask(w.trainer, 4000).json()
    w.admin.post(f"/admin/moderation/payouts/{second['id']}", {"action": "publish"})
    done = w.trainer.get("/wallet").json()["earnings"]
    assert (done["available_cents"], done["paid_out_cents"]) == (0, 4000)
    assert w.admin.post(f"/admin/moderation/payouts/{second['id']}", {"action": "publish"}).status_code == 409


def test_late_cancel_by_athlete_still_pays(env):
    w = setup_world(env)
    rid = _confirmed(w, weeks=2)
    with env.Session() as db:
        first, second = db.query(SessionInstance).filter_by(request_id=rid).order_by(SessionInstance.starts_at).all()
        first.starts_at = utcnow() + timedelta(hours=3)  # до занятия меньше суток
        db.commit()
        first_id, second_id = first.id, second.id
    assert w.athlete.post(f"/sessions/{first_id}/cancel").status_code == 200
    assert w.athlete.post(f"/sessions/{second_id}/cancel").status_code == 200
    e = w.trainer.get("/wallet").json()["earnings"]
    assert (e["available_cents"], e["upcoming_cents"]) == (4000, 0)  # поздняя оплачивается, заблаговременная нет
