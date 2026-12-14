from pathlib import Path
from datetime import timedelta

from app.models import SessionInstance, SessionRequest, utcnow
from app.workflow import expire_stale, mark_done

from .conftest import Api, next_tuesday_utc, setup_world


def book(w, weeks=1, **kw):
    body = {"trainer_id": w.trainer.me["id"], "venue_id": w.venue["id"], "sport": "tennis", "start_at": next_tuesday_utc().isoformat(), "weeks": weeks, **kw}
    return w.athlete.post("/requests", body)


def statuses(r):
    return {p["party"]: p["decision"] for p in r["participations"]}


# ---------- главный сценарий ----------
def test_full_three_party_flow_with_series(env):
    w = setup_world(env)
    r = book(w, weeks=8)
    assert r.status_code == 201, r.text
    req = r.json()
    assert req["status"] == "sent" and set(statuses(req)) == {"athlete", "trainer", "venue"}
    rid = req["id"]

    # площадка не может ответить раньше тренера
    assert w.owner.post(f"/requests/{rid}/decision", {"decision": "agree"}).status_code == 409
    # спортсмен не может подтвердить раньше всех
    assert w.athlete.post(f"/requests/{rid}/decision", {"decision": "agree"}).status_code == 409

    assert w.trainer.post(f"/requests/{rid}/decision", {"decision": "agree"}).json()["status"] == "trainer_agreed"
    assert w.owner.post(f"/requests/{rid}/decision", {"decision": "agree"}).json()["status"] == "venue_agreed"
    final = w.athlete.post(f"/requests/{rid}/decision", {"decision": "agree"}).json()
    assert final["status"] == "confirmed"
    assert len(final["instances"]) == 8

    # занятие появилось в расписании всех трёх
    for who in (w.athlete, w.trainer, w.owner):
        assert len(who.get("/schedule").json()) == 8
    # и уведомления пришли
    assert any(n["type"] == "need_final_confirm" for n in w.athlete.get("/notifications").json())
    assert any(n["type"] == "session_confirmed" for n in w.owner.get("/notifications").json())


def test_free_street_venue_skips_venue_step(env):
    w = setup_world(env, free_venue=True)
    req = book(w).json()
    assert set(statuses(req)) == {"athlete", "trainer"}
    assert w.trainer.post(f"/requests/{req['id']}/decision", {"decision": "agree"}).json()["status"] == "venue_agreed"
    assert w.athlete.post(f"/requests/{req['id']}/decision", {"decision": "agree"}).json()["status"] == "confirmed"


def test_counter_offer_then_athlete_accepts(env):
    w = setup_world(env)
    rid = book(w).json()["id"]
    new_time = (next_tuesday_utc() + timedelta(hours=1)).isoformat()
    r = w.trainer.post(f"/requests/{rid}/decision", {"decision": "counter", "proposed_start_at": new_time}).json()
    assert r["status"] == "counter"
    r = w.athlete.post(f"/requests/{rid}/decision", {"decision": "agree"}).json()
    assert r["status"] == "trainer_agreed"  # теперь снова нужна площадка
    assert r["start_at"].startswith(next_tuesday_utc().replace(hour=(next_tuesday_utc() + timedelta(hours=1)).hour).strftime("%Y-%m-%d"))


def test_counter_outside_availability_rejected(env):
    w = setup_world(env)
    rid = book(w).json()["id"]
    bad = (next_tuesday_utc() + timedelta(days=1)).isoformat()  # среда, слотов нет
    r = w.trainer.post(f"/requests/{rid}/decision", {"decision": "counter", "proposed_start_at": bad})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "trainer_unavailable"


def test_decline_by_venue_notifies_others(env):
    w = setup_world(env)
    rid = book(w).json()["id"]
    w.trainer.post(f"/requests/{rid}/decision", {"decision": "agree"})
    r = w.owner.post(f"/requests/{rid}/decision", {"decision": "decline", "comment": "Корт закрыт"}).json()
    assert r["status"] == "declined"
    assert any(n["type"] == "request_declined" for n in w.athlete.get("/notifications").json())
    assert any(n["type"] == "request_declined" for n in w.trainer.get("/notifications").json())


# ---------- права доступа ----------
def test_stranger_cannot_see_or_decide(env):
    w = setup_world(env)
    rid = book(w).json()["id"]
    stranger = Api(env.client, "+491510000009", "Чужой")
    assert stranger.get(f"/requests/{rid}").status_code == 404
    assert stranger.post(f"/requests/{rid}/decision", {"decision": "agree"}).status_code == 404
    assert stranger.get("/requests").json() == []


def test_athlete_cannot_answer_for_trainer(env):
    w = setup_world(env)
    rid = book(w).json()["id"]
    # спортсмен жмёт agree, пока статус sent: это не его шаг
    r = w.athlete.post(f"/requests/{rid}/decision", {"decision": "agree"})
    assert r.status_code == 409
    assert w.athlete.get(f"/requests/{rid}").json()["status"] == "sent"


def test_unauthenticated_rejected(env):
    assert env.client.get("/api/v1/requests").status_code == 401
    assert env.client.get("/api/v1/admin/queue/venues").status_code == 401


def test_non_admin_cannot_moderate(env):
    w = setup_world(env)
    assert w.athlete.get("/admin/queue/venues").status_code == 403
    assert w.athlete.post("/admin/maintenance/run").status_code == 403


# ---------- слоты и конфликты ----------
def test_cannot_book_outside_trainer_slots(env):
    w = setup_world(env)
    r = book(w, start_at=(next_tuesday_utc() + timedelta(days=1)).isoformat())
    assert r.status_code == 409 and r.json()["detail"]["code"] == "trainer_unavailable"


def test_double_booking_blocked_at_confirmation(env):
    w = setup_world(env)
    other = Api(env.client, "+491510000010", "Лена Фишер")
    a = book(w).json()["id"]
    b = other.post("/requests", {"trainer_id": w.trainer.me["id"], "venue_id": w.venue["id"], "sport": "tennis", "start_at": next_tuesday_utc().isoformat()}).json()["id"]
    for rid, who in ((a, w.athlete), (b, other)):
        w.trainer.post(f"/requests/{rid}/decision", {"decision": "agree"})
        w.owner.post(f"/requests/{rid}/decision", {"decision": "agree"})
    assert w.athlete.post(f"/requests/{a}/decision", {"decision": "agree"}).json()["status"] == "confirmed"
    second = other.post(f"/requests/{b}/decision", {"decision": "agree"})
    assert second.status_code == 409 and second.json()["detail"]["code"] == "slot_taken"


def _second_trainer(env, phone: str, name: str):
    w = setup_world(env)
    t = Api(env.client, phone, name)
    assert t.put("/trainer-profile", {"sports": ["tennis"], "price_cents": 3000, "base_lat": 52.52, "base_lon": 13.40}).status_code == 200
    assert t.put("/availability", [{"weekday": 1, "start_min": 17 * 60, "end_min": 21 * 60}], params={"owner_type": "trainer", "owner_id": t.me["id"]}).status_code == 200
    w.admin.verify_trainer(t.me["id"])
    assert w.admin.post(f"/admin/moderation/trainers/{t.me['id']}", {"action": "publish"}).status_code == 200
    return w, t


def test_venue_double_booking_across_trainers(env):
    w, other = _second_trainer(env, "+491510000004", "Второй тренер")
    a1 = Api(env.client, "+491510000005", "Спортсмен 1")
    a2 = Api(env.client, "+491510000006", "Спортсмен 2")
    when = next_tuesday_utc().isoformat()
    r1 = a1.post("/requests", {"trainer_id": w.trainer.me["id"], "venue_id": w.venue["id"], "sport": "tennis", "start_at": when}).json()["id"]
    r2 = a2.post("/requests", {"trainer_id": other.me["id"], "venue_id": w.venue["id"], "sport": "tennis", "start_at": when}).json()["id"]
    for rid, tr in ((r1, w.trainer), (r2, other)):
        assert tr.post(f"/requests/{rid}/decision", {"decision": "agree"}).status_code == 200
        assert w.owner.post(f"/requests/{rid}/decision", {"decision": "agree"}).status_code == 200
    assert a1.post(f"/requests/{r1}/decision", {"decision": "agree"}).json()["status"] == "confirmed"
    second = a2.post(f"/requests/{r2}/decision", {"decision": "agree"})
    assert second.status_code == 409 and second.json()["detail"]["code"] == "venue_busy"


def test_athlete_cannot_book_two_trainers_at_same_time(env):
    w, other = _second_trainer(env, "+491510000007", "Третий тренер")
    when = next_tuesday_utc().isoformat()
    r1 = w.athlete.post("/requests", {"trainer_id": w.trainer.me["id"], "venue_id": w.venue["id"], "sport": "tennis", "start_at": when}).json()["id"]
    r2 = w.athlete.post("/requests", {"trainer_id": other.me["id"], "venue_id": w.venue["id"], "sport": "tennis", "start_at": when}).json()["id"]
    for rid, tr in ((r1, w.trainer), (r2, other)):
        assert tr.post(f"/requests/{rid}/decision", {"decision": "agree"}).status_code == 200
        assert w.owner.post(f"/requests/{rid}/decision", {"decision": "agree"}).status_code == 200
    assert w.athlete.post(f"/requests/{r1}/decision", {"decision": "agree"}).json()["status"] == "confirmed"
    second = w.athlete.post(f"/requests/{r2}/decision", {"decision": "agree"})
    assert second.status_code == 409 and second.json()["detail"]["code"] == "athlete_busy"


def test_trainer_owning_venue_needs_no_separate_venue_step(env):
    w = setup_world(env)
    v = w.trainer.post("/venues", {"name": "Свой корт", "type": "paid", "lat": 52.53, "lon": 13.38, "price_cents": 1200, "sports": ["tennis"]}).json()
    assert w.admin.post(f"/admin/moderation/venues/{v['id']}", {"action": "publish"}).status_code == 200
    rid = w.athlete.post("/requests", {"trainer_id": w.trainer.me["id"], "venue_id": v["id"], "sport": "tennis", "start_at": next_tuesday_utc().isoformat()}).json()["id"]
    # тренер он же владелец площадки: одно согласие закрывает оба шага
    assert w.trainer.post(f"/requests/{rid}/decision", {"decision": "agree"}).json()["status"] == "venue_agreed"
    assert w.athlete.post(f"/requests/{rid}/decision", {"decision": "agree"}).json()["status"] == "confirmed"


def test_past_time_rejected(env):
    w = setup_world(env)
    r = book(w, start_at=(utcnow() - timedelta(days=2)).isoformat())
    assert r.status_code == 422


# ---------- отмена ----------
def test_cancel_one_date_keeps_series_and_flags_late(env):
    w = setup_world(env)
    rid = book(w, weeks=3).json()["id"]
    w.trainer.post(f"/requests/{rid}/decision", {"decision": "agree"})
    w.owner.post(f"/requests/{rid}/decision", {"decision": "agree"})
    inst = w.athlete.post(f"/requests/{rid}/decision", {"decision": "agree"}).json()["instances"]

    r = w.athlete.post(f"/sessions/{inst[1]['id']}/cancel")
    assert r.status_code == 200 and r.json()["status"] == "cancelled" and r.json()["late_cancel"] is False
    full = w.athlete.get(f"/requests/{rid}").json()
    assert full["status"] == "confirmed"
    assert [i["status"] for i in full["instances"]] == ["confirmed", "cancelled", "confirmed"]

    # занятие меньше чем через 24 часа: отмена помечается как поздняя
    with env.Session() as db:
        db.get(SessionInstance, inst[2]["id"]).starts_at = utcnow() + timedelta(hours=5)
        db.commit()
    assert w.trainer.post(f"/sessions/{inst[2]['id']}/cancel").json()["late_cancel"] is True
    assert w.athlete.post(f"/sessions/{inst[2]['id']}/cancel").status_code == 409  # повторно нельзя


def test_cancel_whole_request(env):
    w = setup_world(env)
    rid = book(w, weeks=4).json()["id"]
    w.trainer.post(f"/requests/{rid}/decision", {"decision": "agree"})
    w.owner.post(f"/requests/{rid}/decision", {"decision": "agree"})
    w.athlete.post(f"/requests/{rid}/decision", {"decision": "agree"})
    r = w.owner.post(f"/requests/{rid}/cancel").json()
    assert r["status"] == "cancelled" and all(i["status"] == "cancelled" for i in r["instances"])


# ---------- таймаут и завершение ----------
def test_unanswered_request_expires_after_24h(env):
    w = setup_world(env)
    rid = book(w).json()["id"]
    with env.Session() as db:
        assert expire_stale(db, now=utcnow() + timedelta(hours=23)) == 0
        assert expire_stale(db, now=utcnow() + timedelta(hours=25)) == 1
        db.commit()
    assert w.athlete.get(f"/requests/{rid}").json()["status"] == "expired"
    assert any(n["type"] == "request_expired" for n in w.athlete.get("/notifications").json())
    assert w.trainer.post(f"/requests/{rid}/decision", {"decision": "agree"}).status_code == 409


def test_done_and_review_flow(env):
    w = setup_world(env)
    rid = book(w).json()["id"]
    w.trainer.post(f"/requests/{rid}/decision", {"decision": "agree"})
    w.owner.post(f"/requests/{rid}/decision", {"decision": "agree"})
    inst = w.athlete.post(f"/requests/{rid}/decision", {"decision": "agree"}).json()["instances"][0]

    assert w.athlete.post("/reviews", {"instance_id": inst["id"], "stars": 5}).status_code == 409  # ещё не проведено
    with env.Session() as db:
        mark_done(db, now=utcnow() + timedelta(days=30))
        db.commit()
    assert w.athlete.get(f"/requests/{rid}").json()["status"] == "done"
    r = w.athlete.post("/reviews", {"instance_id": inst["id"], "stars": 5, "tags": ["Вовремя"], "text": "Отлично"})
    assert r.status_code == 201
    assert w.athlete.post("/reviews", {"instance_id": inst["id"], "stars": 4}).status_code == 409
    tid = w.trainer.me["id"]
    assert w.athlete.get(f"/trainers/{tid}/reviews").json() == []  # пока не прошёл модерацию
    rev_id = w.admin.get("/admin/queue/reviews").json()[0]["id"]
    w.admin.post(f"/admin/moderation/reviews/{rev_id}", {"action": "publish"})
    assert len(w.athlete.get(f"/trainers/{tid}/reviews").json()) == 1
    shown = w.athlete.get(f"/trainers/{tid}").json()
    assert (shown["rating"], shown["reviews_count"]) == (5.0, 1)  # рейтинг считается только по опубликованным


# ---------- каталог и модерация ----------
def test_catalog_shows_only_published_and_filters_by_distance(env):
    w = setup_world(env)
    near = w.athlete.get("/trainers", params={"lat": 52.52, "lon": 13.40, "radius_km": 5, "sport": "tennis"}).json()
    assert [t["id"] for t in near] == [w.trainer.me["id"]] and near[0]["distance_km"] < 1
    assert w.athlete.get("/trainers", params={"lat": 48.2, "lon": 16.37, "radius_km": 5}).json() == []  # Вена далеко
    assert w.athlete.get("/trainers", params={"sport": "yoga"}).json() == []

    pending = Api(env.client, "+491510000020", "Новичок")
    pending.put("/trainer-profile", {"sports": ["yoga"], "price_cents": 3000, "base_lat": 52.5, "base_lon": 13.4})
    assert w.athlete.get("/trainers", params={"sport": "yoga"}).json() == []  # ещё не опубликован
    assert w.athlete.get(f"/trainers/{pending.me['id']}").status_code == 404


def test_user_submitted_street_venue_needs_moderation_and_rejection_needs_reason(env):
    w = setup_world(env)
    v = w.athlete.post("/venues", {"name": "Двор", "type": "free_outdoor", "lat": 52.5, "lon": 13.4, "sports": ["workout"]}).json()
    assert v["moderation_status"] == "pending"
    # бесплатную площадку без владельца может править тот, кто её предложил
    upd = w.athlete.patch(f"/venues/{v['id']}", {"name": "Двор у дома", "type": "free_outdoor", "lat": 52.5, "lon": 13.4, "sports": ["workout"]})
    assert upd.status_code == 200 and upd.json()["name"] == "Двор у дома"
    assert w.athlete.get(f"/me/venues/{v['id']}").json()["name"] == "Двор у дома"
    assert all(x["id"] != v["id"] for x in w.athlete.get("/venues").json())
    assert w.admin.post(f"/admin/moderation/venues/{v['id']}", {"action": "reject"}).status_code == 422
    assert w.admin.post(f"/admin/moderation/venues/{v['id']}", {"action": "reject", "reason": "Дубликат"}).status_code == 200
    assert any(n["type"] == "moderation_rejected" for n in w.athlete.get("/notifications").json())
    assert w.admin.post(f"/admin/moderation/venues/{v['id']}", {"action": "publish"}).status_code == 409  # уже обработано


def test_free_venue_cannot_have_price(env):
    w = setup_world(env)
    r = w.athlete.post("/venues", {"name": "Двор", "type": "free_outdoor", "price_cents": 500, "lat": 1, "lon": 1, "sports": ["x"]})
    assert r.status_code == 422


def test_verification_visit_sets_personal_badge(env):
    w = setup_world(env)
    tid = w.trainer.me["id"]
    w.trainer.c.patch("/api/v1/me", json={"name": "Новое имя"}, headers=w.trainer.h)
    assert w.admin.post(f"/admin/moderation/trainers/{tid}", {"action": "publish"}).status_code == 409
    assert w.athlete.get(f"/trainers/{tid}").status_code == 404
    visit = w.admin.post("/admin/visits", {"target_type": "trainer", "target_id": tid, "courier_partner": "Berlin Verify GmbH"}).json()
    w.admin.post(f"/admin/visits/{visit['id']}/result", {"result": "done"})
    assert w.admin.post(f"/admin/moderation/trainers/{tid}", {"action": "publish"}).status_code == 200
    assert w.athlete.get(f"/trainers/{tid}").json()["verified_personally"] is True
    assert any(n["type"] == "verified_personally" for n in w.trainer.get("/notifications").json())


def test_name_change_resets_trainer_verification(env):
    w = setup_world(env)
    tid = w.trainer.me["id"]
    w.trainer.c.patch("/api/v1/me", json={"name": "Другое Имя"}, headers=w.trainer.h)
    assert w.athlete.get(f"/trainers/{tid}").status_code == 404  # снова на модерации


# ---------- авторизация ----------
def test_otp_wrong_code_and_attempt_limit(env):
    c = env.client
    c.post("/api/v1/auth/otp/request", json={"phone": "+491519999999"})
    for _ in range(5):
        assert c.post("/api/v1/auth/otp/verify", json={"phone": "+491519999999", "code": "0000"}).status_code in (400, 429)
    # после лимита даже верный код не проходит
    with env.Session() as db:
        from app.models import OtpCode

        assert db.query(OtpCode).one().attempts == 5
    assert c.post("/api/v1/auth/otp/verify", json={"phone": "+491519999999", "code": "1234"}).status_code == 429


def test_otp_request_rate_limit_and_phone_validation(env):
    c = env.client
    assert c.post("/api/v1/auth/otp/request", json={"phone": "89151234567"}).status_code == 422
    for _ in range(5):
        assert c.post("/api/v1/auth/otp/request", json={"phone": "+491518888888"}).status_code == 200
    assert c.post("/api/v1/auth/otp/request", json={"phone": "+491518888888"}).status_code == 429


def test_refresh_token_cannot_be_used_as_access(env):
    c = env.client
    code = c.post("/api/v1/auth/otp/request", json={"phone": "+491517777777"}).json()["dev_code"]
    t = c.post("/api/v1/auth/otp/verify", json={"phone": "+491517777777", "code": code}).json()
    assert c.get("/api/v1/me", headers={"Authorization": f"Bearer {t['refresh_token']}"}).status_code == 401
    new = c.post("/api/v1/auth/refresh", json={"refresh_token": t["refresh_token"]}).json()
    assert c.get("/api/v1/me", headers={"Authorization": f"Bearer {new['access_token']}"}).status_code == 200


def test_old_otp_code_cannot_be_reused_after_new_request(env):
    c = env.client
    phone = "+491511230001"
    first = c.post("/api/v1/auth/otp/request", json={"phone": phone}).json()["dev_code"]
    second = c.post("/api/v1/auth/otp/request", json={"phone": phone}).json()["dev_code"]
    assert c.post("/api/v1/auth/otp/verify", json={"phone": phone, "code": second}).status_code == 200
    # старый код (и повторно уже использованный) больше не проходит
    assert c.post("/api/v1/auth/otp/verify", json={"phone": phone, "code": first}).status_code == 400
    assert c.post("/api/v1/auth/otp/verify", json={"phone": phone, "code": second}).status_code == 400


def test_logout_revokes_session(env):
    c = env.client
    code = c.post("/api/v1/auth/otp/request", json={"phone": "+491511230002"}).json()["dev_code"]
    t = c.post("/api/v1/auth/otp/verify", json={"phone": "+491511230002", "code": code}).json()
    assert c.post("/api/v1/auth/logout", json={"refresh_token": t["refresh_token"]}).status_code == 200
    assert c.post("/api/v1/auth/refresh", json={"refresh_token": t["refresh_token"]}).status_code == 401
    assert c.get("/api/v1/me", headers={"Authorization": f"Bearer {t['access_token']}"}).status_code == 401


def test_my_venues_includes_unpublished(env):
    w = setup_world(env)
    mine = w.owner.get("/me/venues").json()
    assert [v["id"] for v in mine] == [w.venue["id"]]
    pending = w.owner.post("/venues", {"name": "Новый корт", "type": "paid", "lat": 52.5, "lon": 13.4, "price_cents": 900, "sports": ["tennis"]}).json()
    ids = {v["id"]: v["moderation_status"] for v in w.owner.get("/me/venues").json()}
    assert ids[pending["id"]] == "pending"
    assert w.athlete.get("/me/venues").json() == []


def test_my_venues_search_pagination_and_detail(env):
    w = setup_world(env)
    pending = w.owner.post("/venues", {"name": "Новый корт", "type": "paid", "lat": 52.5, "lon": 13.4, "price_cents": 900, "sports": ["tennis"]}).json()
    first = w.owner.get("/me/venues", params={"limit": 1}).json()
    assert len(first) == 1 and first[0]["id"] == pending["id"]  # новые свои площадки — первыми
    found = w.owner.get("/me/venues", params={"q": "Новый"}).json()
    assert [v["id"] for v in found] == [pending["id"]]
    assert w.owner.get(f"/me/venues/{pending['id']}").json()["name"] == "Новый корт"
    # чужая площадка не раскрывается даже по прямому id
    assert w.athlete.get(f"/me/venues/{pending['id']}").status_code == 404


def test_admin_lists_assigned_visits(env):
    w = setup_world(env)
    v = w.admin.post("/admin/visits", {"target_type": "trainer", "target_id": w.trainer.me["id"], "courier_partner": "Kurier GmbH"}).json()
    assert [x["id"] for x in w.admin.get("/admin/visits").json()] == [v["id"]]
    assert w.athlete.get("/admin/visits").status_code == 403
    w.admin.post(f"/admin/visits/{v['id']}/result", {"result": "done"})
    assert w.admin.get("/admin/visits").json() == []


def test_venue_filters_indoor_and_price(env):
    w = setup_world(env)  # платная площадка (не в зале)
    gym = w.owner.post("/venues", {"name": "Fit Studio", "type": "fitness_center", "lat": 52.52, "lon": 13.4, "price_cents": 1000, "sports": ["fitness"]}).json()
    park = w.athlete.post("/venues", {"name": "Парк", "type": "free_outdoor", "indoor": True, "lat": 52.51, "lon": 13.35, "sports": ["running"]}).json()
    assert gym["indoor"] is True and park["indoor"] is False  # тип сильнее флага
    for v in (gym, park):
        w.admin.post(f"/admin/moderation/venues/{v['id']}", {"action": "publish"})
    names = lambda **p: sorted(v["name"] for v in w.athlete.get("/venues", params=p).json())
    assert names(indoor="true") == ["Fit Studio"]
    assert names(indoor="false") == ["Tennis Club Mitte", "Парк"]
    assert names(free="true") == ["Парк"]
    assert names(free="false") == ["Fit Studio", "Tennis Club Mitte"]
    assert names(indoor="false", free="false") == ["Tennis Club Mitte"]


JPEG_VENUE = (Path(__file__).resolve().parents[1] / "scripts/demo_media/anna.jpg").read_bytes()


def test_venue_photo_upload_read_and_delete(env):
    w = setup_world(env)
    vid = w.venue["id"]
    c, h = w.owner.c, w.owner.h
    assert c.get(f"/api/v1/venues/{vid}/photo").status_code == 404
    assert w.athlete.get("/venues").json()[0]["photo_v"] == 0
    assert c.put(f"/api/v1/me/venues/{vid}/photo", content=JPEG_VENUE, headers={**h, "Content-Type": "image/jpeg"}).status_code == 200
    ver = w.athlete.get(f"/venues/{vid}").json()["photo_v"]
    assert ver > 0
    pub = c.get(f"/api/v1/venues/{vid}/photo")  # открыто без входа, для <img>
    assert pub.status_code == 200 and pub.headers["content-type"] == "image/jpeg" and pub.headers["x-content-type-options"] == "nosniff"
    # чужую площадку менять нельзя, свою без входа тоже
    assert c.put(f"/api/v1/me/venues/{vid}/photo", content=JPEG_VENUE, headers=w.athlete.h).status_code == 404
    assert c.put(f"/api/v1/me/venues/{vid}/photo", content=JPEG_VENUE).status_code == 401
    assert c.put(f"/api/v1/me/venues/{vid}/photo", content=b"<svg onload=alert(1)>", headers=h).status_code == 415
    assert c.delete(f"/api/v1/me/venues/{vid}/photo", headers=h).json()["photo_v"] == 0
    assert w.athlete.get(f"/venues/{vid}").json()["photo_v"] == 0
    assert c.get(f"/api/v1/venues/{vid}/photo").status_code == 404
