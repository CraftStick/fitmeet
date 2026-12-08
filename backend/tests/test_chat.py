from pathlib import Path
from .conftest import Api, setup_world


def open_chat(u, other_id):
    return u.post("/chats", {"user_id": other_id})


def test_athlete_can_message_published_trainer_and_trainer_replies(env):
    w = setup_world(env)
    chat = open_chat(w.athlete, w.trainer.me["id"])
    assert chat.status_code == 200 and chat.json()["other_name"] == "Анна Мюллер"
    cid = chat.json()["id"]
    assert open_chat(w.athlete, w.trainer.me["id"]).json()["id"] == cid  # тот же диалог
    assert w.athlete.get("/chats").json() == []  # пустые диалоги не показываем
    assert w.athlete.post(f"/chats/{cid}/messages", {"text": "  Здравствуйте, есть время в среду?  "}).json()["text"] == "Здравствуйте, есть время в среду?"
    inbox = w.trainer.get("/chats").json()
    assert len(inbox) == 1 and inbox[0]["unread"] == 1 and inbox[0]["other_name"] == "Иван Крафт" and inbox[0]["last_text"].startswith("Здравствуйте")
    assert w.trainer.get("/chats/unread").json() == {"count": 1}
    msgs = w.trainer.get(f"/chats/{cid}/messages").json()
    assert [m["text"][:5] for m in msgs] == ["Здрав"]
    w.trainer.post(f"/chats/{cid}/read")
    assert w.trainer.get("/chats/unread").json() == {"count": 0}
    assert w.trainer.post(f"/chats/{cid}/messages", {"text": "Да, в 18:00"}).status_code == 201
    new = w.athlete.get(f"/chats/{cid}/messages", params={"after": msgs[-1]["id"]}).json()
    assert [m["text"] for m in new] == ["Да, в 18:00"]


def test_only_participants_see_chat(env):
    w = setup_world(env)
    cid = open_chat(w.athlete, w.trainer.me["id"]).json()["id"]
    w.athlete.post(f"/chats/{cid}/messages", {"text": "привет"})
    for path in (f"/chats/{cid}", f"/chats/{cid}/messages"):
        assert w.owner.get(path).status_code == 404
    assert w.owner.post(f"/chats/{cid}/messages", {"text": "я лишний"}).status_code == 404
    assert w.owner.post(f"/chats/{cid}/read").status_code == 404


def test_cannot_open_chat_with_random_user_or_self(env):
    w = setup_world(env)
    assert open_chat(w.athlete, w.owner.me["id"]).status_code == 403  # не тренер и нет общей заявки
    assert open_chat(w.athlete, w.athlete.me["id"]).status_code == 422
    assert open_chat(w.athlete, 99999).status_code == 404


def test_participants_of_a_request_can_chat(env):
    from .test_flow import book

    w = setup_world(env)
    assert book(w).status_code == 201
    assert open_chat(w.trainer, w.athlete.me["id"]).status_code == 200  # тренер пишет спортсмену по заявке
    assert open_chat(w.owner, w.athlete.me["id"]).status_code == 200  # площадка тоже сторона заявки
    stranger = Api(env.client, "+491510000066", "Чужой")
    assert open_chat(stranger, w.athlete.me["id"]).status_code == 403


def test_unpublished_trainer_cannot_be_contacted(env):
    w = setup_world(env)
    fresh = Api(env.client, "+491510000088", "Новичок")
    fresh.put("/trainer-profile", {"sports": ["tennis"], "price_cents": 1000, "base_lat": 52.5, "base_lon": 13.4})
    assert open_chat(w.athlete, fresh.me["id"]).status_code == 403


def test_message_validation_and_rate_limit(env):
    w = setup_world(env)
    cid = open_chat(w.athlete, w.trainer.me["id"]).json()["id"]
    assert w.athlete.post(f"/chats/{cid}/messages", {"text": "   "}).status_code == 422
    assert w.athlete.post(f"/chats/{cid}/messages", {"text": "x" * 1001}).status_code == 422
    for i in range(20):
        assert w.athlete.post(f"/chats/{cid}/messages", {"text": f"m{i}"}).status_code == 201
    assert w.athlete.post(f"/chats/{cid}/messages", {"text": "лишнее"}).status_code == 429


def test_notification_only_for_first_unread_message(env):
    w = setup_world(env)
    cid = open_chat(w.athlete, w.trainer.me["id"]).json()["id"]
    for i in range(3):
        w.athlete.post(f"/chats/{cid}/messages", {"text": f"сообщение {i}"})
    notes = [n for n in w.trainer.get("/notifications").json() if n["type"] == "chat_message"]
    assert len(notes) == 1 and notes[0]["payload"]["chat_id"] == cid
    assert "сообщение" not in str(notes[0]["payload"])  # текст переписки не попадает в уведомления
    w.trainer.post(f"/chats/{cid}/read")
    w.athlete.post(f"/chats/{cid}/messages", {"text": "ещё"})
    # собеседник прочитал переписку, поэтому следующее сообщение снова вызывает уведомление
    assert len([n for n in w.trainer.get("/notifications").json() if n["type"] == "chat_message"]) == 2


def test_presence_and_typing_status(env):
    w = setup_world(env)
    cid = open_chat(w.athlete, w.trainer.me["id"]).json()["id"]
    w.trainer.get("/me")  # любой запрос тренера отмечает его «в сети»
    info = w.athlete.get(f"/chats/{cid}").json()
    assert info["other_online"] is True and info["other_last_seen_at"] is not None and info["other_typing"] is False
    assert w.trainer.post(f"/chats/{cid}/typing").status_code == 200
    assert w.athlete.get(f"/chats/{cid}").json()["other_typing"] is True
    assert w.trainer.get(f"/chats/{cid}").json()["other_typing"] is False  # о себе «печатает» не показываем
    assert w.owner.post(f"/chats/{cid}/typing").status_code == 404  # чужой чат


def _two_chats(w):
    from .conftest import next_tuesday_utc

    req = w.athlete.post("/requests", {"trainer_id": w.trainer.me["id"], "venue_id": w.venue["id"], "sport": "tennis", "start_at": next_tuesday_utc().isoformat()})
    assert req.status_code == 201  # у спортсмена и владельца площадки теперь общая заявка
    c1 = open_chat(w.athlete, w.trainer.me["id"]).json()["id"]
    c2 = open_chat(w.athlete, w.owner.me["id"]).json()["id"]
    w.athlete.post(f"/chats/{c1}/messages", {"text": "первый"})
    w.athlete.post(f"/chats/{c2}/messages", {"text": "второй"})
    return c1, c2


def ids(u):
    return [c["id"] for c in u.get("/chats").json()]


def test_pin_chat_is_personal_and_goes_first(env):
    w = setup_world(env)
    c1, c2 = _two_chats(w)
    assert ids(w.athlete) == [c2, c1]  # новее выше
    pinned = w.athlete.post(f"/chats/{c1}/pin", {"pinned": True})
    assert pinned.status_code == 200 and pinned.json()["pinned"] is True
    assert ids(w.athlete) == [c1, c2]  # закреплённый сверху
    assert w.trainer.get(f"/chats/{c1}").json()["pinned"] is False  # у собеседника своё
    assert w.owner.post(f"/chats/{c1}/pin", {"pinned": True}).status_code == 404  # чужой чат
    assert w.athlete.post(f"/chats/{c1}/pin", {"pinned": False}).json()["pinned"] is False


def test_delete_chat_for_me_keeps_it_for_the_other_side(env):
    w = setup_world(env)
    c1, c2 = _two_chats(w)
    w.athlete.post(f"/chats/{c1}/pin", {"pinned": True})
    assert w.athlete.delete(f"/chats/{c1}").status_code == 200
    assert ids(w.athlete) == [c2]
    assert w.athlete.get(f"/chats/{c1}/messages").json() == []
    assert [m["text"] for m in w.trainer.get(f"/chats/{c1}/messages").json()] == ["первый"]  # у тренера осталось
    w.trainer.post(f"/chats/{c1}/messages", {"text": "ответ"})
    back = w.athlete.get("/chats").json()
    assert {c["id"] for c in back} == {c1, c2}  # новое сообщение вернуло чат
    assert [m["text"] for m in w.athlete.get(f"/chats/{c1}/messages").json()] == ["ответ"]  # старого не видно
    assert next(c for c in back if c["id"] == c1)["pinned"] is False  # закрепление сбросилось
    assert w.owner.delete(f"/chats/{c1}").status_code == 404


def test_delete_chat_for_everyone(env):
    w = setup_world(env)
    c1, c2 = _two_chats(w)
    assert w.athlete.delete(f"/chats/{c1}", params={"for_all": "true"}).status_code == 200
    assert ids(w.athlete) == [c2] and w.trainer.get("/chats").json() == []
    assert w.trainer.get(f"/chats/{c1}/messages").json() == []
    assert w.trainer.get("/chats/unread").json() == {"count": 0}


def test_delete_message_for_me_and_for_everyone(env):
    w = setup_world(env)
    cid = open_chat(w.athlete, w.trainer.me["id"]).json()["id"]
    m1 = w.athlete.post(f"/chats/{cid}/messages", {"text": "одно"}).json()["id"]
    m2 = w.athlete.post(f"/chats/{cid}/messages", {"text": "два"}).json()["id"]
    # у себя: у собеседника остаётся
    assert w.trainer.delete(f"/chats/{cid}/messages/{m1}").status_code == 200
    assert [m["id"] for m in w.trainer.get(f"/chats/{cid}/messages").json()] == [m2]
    assert [m["id"] for m in w.athlete.get(f"/chats/{cid}/messages").json()] == [m1, m2]
    # у всех: только своё; текст стирается у обоих, остаётся пометка
    assert w.trainer.delete(f"/chats/{cid}/messages/{m2}", params={"for_all": "true"}).status_code == 403
    assert w.athlete.delete(f"/chats/{cid}/messages/{m2}", params={"for_all": "true"}).status_code == 200
    for u in (w.athlete, w.trainer):
        got = {m["id"]: m for m in u.get(f"/chats/{cid}/messages").json()}
        assert got[m2]["deleted_all"] is True and got[m2]["text"] == ""
    inbox = w.trainer.get("/chats").json()
    assert inbox == [] or inbox[0]["last_deleted"] is True  # последнее сообщение — «удалено»
    assert w.trainer.get("/chats/unread").json() == {"count": 0}  # удалённое не считается непрочитанным
    assert w.owner.delete(f"/chats/{cid}/messages/{m1}").status_code == 404  # чужой чат


JPEG = (Path(__file__).resolve().parents[1] / "scripts/demo_media/anna.jpg").read_bytes()


def test_avatar_upload_read_and_delete(env):
    w = setup_world(env)
    h = w.trainer.h
    c = w.trainer.c
    assert w.trainer.get("/me").json()["avatar_v"] == 0
    assert c.get(f"/api/v1/users/{w.trainer.me['id']}/avatar").status_code == 404
    r = c.put("/api/v1/me/avatar", content=JPEG, headers={**h, "Content-Type": "image/jpeg"})
    ver = r.json()["avatar_v"]
    assert r.status_code == 200 and ver > 0
    assert w.trainer.get("/me").json()["avatar_v"] == ver
    pub = c.get(f"/api/v1/users/{w.trainer.me['id']}/avatar")  # открыто без токена, для <img>
    assert pub.status_code == 200 and pub.content == JPEG and pub.headers["content-type"] == "image/jpeg"
    assert "immutable" in pub.headers["cache-control"] and pub.headers["x-content-type-options"] == "nosniff"
    # версия видна в списке тренеров и в чате у собеседника
    assert any(t["id"] == w.trainer.me["id"] and t["avatar_v"] == ver for t in w.athlete.get("/trainers").json())
    cid = open_chat(w.athlete, w.trainer.me["id"]).json()["id"]
    assert w.athlete.get(f"/chats/{cid}").json()["other_avatar_v"] == ver
    # не картинка и слишком большое отклоняются; тип определяем по содержимому, а не по заголовку
    assert c.put("/api/v1/me/avatar", content=b"<svg onload=alert(1)>", headers={**h, "Content-Type": "image/jpeg"}).status_code == 415
    assert c.put("/api/v1/me/avatar", content=JPEG + b"0" * 400_000, headers={**h, "Content-Type": "image/jpeg"}).status_code == 413
    assert c.put("/api/v1/me/avatar", content=JPEG).status_code == 401  # без входа нельзя
    assert c.delete("/api/v1/me/avatar", headers=h).json()["avatar_v"] == 0
    assert w.trainer.get("/me").json()["avatar_v"] == 0  # приложение не должно думать, что фото ещё есть
    assert c.get(f"/api/v1/users/{w.trainer.me['id']}/avatar").status_code == 404
