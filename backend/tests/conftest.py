import os
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import settings
from app.db import Base, get_db
from app.main import app


@pytest.fixture()
def env():
    # TEST_DATABASE_URL=postgresql+psycopg://... прогоняет те же тесты на PostgreSQL
    pg_url = os.getenv("TEST_DATABASE_URL")
    if pg_url:
        engine = create_engine(pg_url)
        Base.metadata.drop_all(engine)
    else:
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override
    settings.admin_phones.add("+490000000001")
    client = TestClient(app)
    yield type("Env", (), {"client": client, "Session": Session})
    app.dependency_overrides.clear()
    settings.admin_phones.discard("+490000000001")


class Api:
    """Небольшая обёртка: вход по OTP и вызовы с токеном."""

    def __init__(self, client: TestClient, phone: str, name: str):
        self.c = client
        code = client.post("/api/v1/auth/otp/request", json={"phone": phone}).json()["dev_code"]
        tokens = client.post("/api/v1/auth/otp/verify", json={"phone": phone, "code": code}).json()
        self.h = {"Authorization": f"Bearer {tokens['access_token']}"}
        self.me = client.patch("/api/v1/me", json={"name": name}, headers=self.h).json()

    def verify_trainer(self, uid):
        visit = self.post("/admin/visits", {"target_type": "trainer", "target_id": uid, "courier_partner": "Test"})
        assert self.post(f"/admin/visits/{visit.json()['id']}/result", {"result": "done"}).status_code == 200

    def get(self, url, **kw):
        return self.c.get("/api/v1" + url, headers=self.h, **kw)

    def post(self, url, json=None):
        return self.c.post("/api/v1" + url, json=json, headers=self.h)

    def delete(self, url, **kw):
        return self.c.delete("/api/v1" + url, headers=self.h, **kw)

    def put(self, url, json=None, **kw):
        return self.c.put("/api/v1" + url, json=json, headers=self.h, **kw)

    def patch(self, url, json=None, **kw):
        return self.c.patch("/api/v1" + url, json=json, headers=self.h, **kw)


def next_tuesday_utc(hour_local: int = 18, min_days: int = 3) -> datetime:
    """Ближайший вторник в hour_local по Берлину, не раньше чем через min_days дней (в UTC, с tz)."""
    berlin = ZoneInfo("Europe/Berlin")
    d = datetime.now(berlin).replace(hour=hour_local, minute=0, second=0, microsecond=0) + timedelta(days=min_days)
    while d.weekday() != 1:
        d += timedelta(days=1)
    return d.astimezone(timezone.utc)


def setup_world(env, free_venue: bool = False):
    """Админ, опубликованный тренер со слотами по вторникам, площадка, спортсмен."""
    c = env.client
    admin = Api(c, "+490000000001", "Админ")
    trainer = Api(c, "+491510000001", "Анна Мюллер")
    athlete = Api(c, "+491510000002", "Иван Крафт")
    owner = Api(c, "+491510000003", "Владелец корта")

    assert trainer.put("/trainer-profile", {"sports": ["tennis"], "price_cents": 4000, "base_lat": 52.52, "base_lon": 13.40}).status_code == 200
    assert trainer.put("/availability", [{"weekday": 1, "start_min": 17 * 60, "end_min": 21 * 60}], params={"owner_type": "trainer", "owner_id": trainer.me["id"]}).status_code == 200
    admin.verify_trainer(trainer.me["id"])
    assert admin.post(f"/admin/moderation/trainers/{trainer.me['id']}", {"action": "publish"}).status_code == 200

    if free_venue:
        v = athlete.post("/venues", {"name": "Парк", "type": "free_outdoor", "lat": 52.51, "lon": 13.35, "sports": ["tennis"]}).json()
    else:
        v = owner.post("/venues", {"name": "Tennis Club Mitte", "type": "paid", "lat": 52.53, "lon": 13.38, "price_cents": 1200, "sports": ["tennis"]}).json()
    assert admin.post(f"/admin/moderation/venues/{v['id']}", {"action": "publish"}).status_code == 200
    return type("World", (), {"admin": admin, "trainer": trainer, "athlete": athlete, "owner": owner, "venue": v})
