from tests.conftest import setup_world


def test_venue_review_goes_through_moderation(env):
    w = setup_world(env)
    vid = w.venue["id"]
    url = f"/venues/{vid}/reviews"
    assert w.athlete.get(url + "/mine").json() == {"status": None, "can_review": True, "own": False}
    assert w.owner.post(url, {"stars": 5}).status_code == 403  # свою площадку не оценивают
    assert w.athlete.post(url, {"stars": 6}).status_code == 422
    assert w.athlete.post(url, {"stars": 4, "tags": ["clean"], "text": "Чисто"}).status_code == 201
    assert w.athlete.post(url, {"stars": 1}).status_code == 409
    assert w.athlete.get(url).json() == []  # пока не прошёл модерацию
    assert w.athlete.get(url + "/mine").json() == {"status": "pending", "can_review": False, "own": False}

    queued = w.admin.get("/admin/queue/venue_reviews").json()
    assert queued[0]["venue_name"] == w.venue["name"]
    assert w.admin.post(f"/admin/moderation/venue_reviews/{queued[0]['id']}", {"action": "publish"}).status_code == 200

    assert [r["text"] for r in w.athlete.get(url).json()] == ["Чисто"]
    shown = w.athlete.get(f"/venues/{vid}").json()
    assert (shown["rating"], shown["reviews_count"]) == (4.0, 1)
    listed = w.athlete.get("/venues", params={"lat": 52.53, "lon": 13.38}).json()
    assert listed[0]["reviews_count"] == 1
    # рейтинг тренера от отзывов о месте не меняется
    assert w.athlete.get(f"/trainers/{w.trainer.me['id']}").json()["reviews_count"] == 0


def test_rejected_venue_review_is_hidden(env):
    w = setup_world(env)
    url = f"/venues/{w.venue['id']}/reviews"
    rid = w.athlete.post(url, {"stars": 1, "text": "спам"}).json()["id"]
    w.admin.post(f"/admin/moderation/venue_reviews/{rid}", {"action": "reject", "reason": "спам"})
    assert w.athlete.get(url).json() == []
    assert w.athlete.get(f"/venues/{w.venue['id']}").json()["rating"] is None
