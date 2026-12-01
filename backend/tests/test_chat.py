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
