from datetime import timedelta

from app.models import SessionInstance, SessionRequest, utcnow
from app.workflow import expire_past
from tests.conftest import next_tuesday_utc, setup_world


def _body(w, **extra):
    return {"trainer_id": w.trainer.me["id"], "venue_id": w.venue["id"], "sport": "tennis", "start_at": next_tuesday_utc(18).isoformat(), "duration_min": 60, **extra}


def test_venue_must_offer_the_sport(env):
    w = setup_world(env)
    w.trainer.put("/trainer-profile", {"sports": ["tennis", "boxing"], "price_cents": 4000, "base_lat": 52.52, "base_lon": 13.40})
    w.admin.verify_trainer(w.trainer.me["id"])
    w.admin.post(f"/admin/moderation/trainers/{w.trainer.me['id']}", {"action": "publish"})
    r = w.athlete.post("/requests", _body(w, sport="boxing"))
    assert r.status_code == 422 and r.json()["detail"]["code"] == "venue_sport"


def test_finished_session_cannot_be_cancelled_and_review_is_marked(env):
    w = setup_world(env)
    rid = w.athlete.post("/requests", _body(w)).json()["id"]
    for who in (w.trainer, w.owner, w.athlete):
        who.post(f"/requests/{rid}/decision", {"decision": "agree"})
    with env.Session() as db:
        inst = db.query(SessionInstance).filter_by(request_id=rid).one()
        inst.starts_at, inst.status = utcnow() - timedelta(days=1), "done"
        db.commit()
        iid = inst.id
    assert w.athlete.post(f"/requests/{rid}/cancel").status_code == 409
    assert w.athlete.get(f"/requests/{rid}").json()["instances"][0]["reviewed"] is False
    assert w.athlete.post("/reviews", {"instance_id": iid, "stars": 5}).status_code == 201
    assert w.athlete.get(f"/requests/{rid}").json()["instances"][0]["reviewed"] is True
    assert w.athlete.get("/schedule").json()[0]["reviewed"] is True


def test_request_for_a_past_time_expires(env):
    w = setup_world(env)
    rid = w.athlete.post("/requests", _body(w)).json()["id"]
    with env.Session() as db:
        assert expire_past(db) == 0  # время ещё впереди, и молчание тут не считается
        db.get(SessionRequest, rid).start_at = utcnow() - timedelta(hours=1)
        db.commit()
        assert expire_past(db) == 1
        db.commit()
    assert w.athlete.get(f"/requests/{rid}").json()["status"] == "expired"
