import asyncio
import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import models  # noqa: F401  (регистрирует таблицы)
from .config import settings
from .db import Base, SessionLocal, engine
from .workflow import expire_past, mark_done
from .routers import admin, auth, avatars, catalog, chat, requests, wallet

def tidy_demo() -> None:
    """Прошедшие занятия становятся проведёнными, заявки на прошедшее время закрываются.

    Правило «нет ответа 24 часа» здесь не применяется, иначе демо-заявки пропадали бы за сутки.
    На проде всё это делает воркер app.jobs."""
    with SessionLocal() as db:
        expire_past(db)
        mark_done(db)
        db.commit()


async def _tidy_forever() -> None:
    while True:
        try:
            await asyncio.to_thread(tidy_demo)
        except Exception:  # noqa: BLE001: одна ошибка не должна останавливать цикл
            logging.getLogger("fitmeet").exception("demo tidy failed")
        await asyncio.sleep(60)


@asynccontextmanager
async def lifespan(_: FastAPI):
    if not settings.otp_dev_mode and settings.jwt_secret.startswith("dev-secret"):
        raise RuntimeError("На проде задайте JWT_SECRET (и OTP_DEV_MODE=0)")
    # SQLite (разработка, тесты): создаём таблицы сами. На PostgreSQL схема ведётся миграциями Alembic.
    if settings.database_url.startswith("sqlite"):
        Base.metadata.create_all(engine)
    task = asyncio.create_task(_tidy_forever()) if settings.demo_mode else None
    yield
    if task:
        task.cancel()


app = FastAPI(title="FitMeet API", version="0.1.0", description="Поиск тренера и площадки с трёхсторонним согласованием занятия", lifespan=lifespan)

app.add_middleware(CORSMiddleware, allow_origins=["*"] if settings.otp_dev_mode else [], allow_methods=["*"], allow_headers=["*"])



@app.middleware("http")
async def revalidate_static(request, call_next):
    """Статика всегда сверяется с сервером по ETag: обновление приложения доходит сразу, а трафик минимальный."""
    resp = await call_next(request)
    if not request.url.path.startswith("/api/"):
        resp.headers.setdefault("Cache-Control", "no-cache")
    return resp


for r in (auth.router, catalog.router, requests.router, chat.router, admin.router, avatars.router, wallet.router):
    app.include_router(r, prefix="/api/v1")


@app.get("/health")
def health():
    return {"status": "ok"}


# Веб-приложение (PWA) раздаётся с того же адреса, что и API. Монтируем последним, чтобы /api и /health были в приоритете.
_here = Path(__file__).resolve()
for _cand in (os.getenv("WEB_DIR"), _here.parents[1] / "web", _here.parents[2] / "web"):
    if _cand and Path(_cand).is_dir():
        app.mount("/", StaticFiles(directory=_cand, html=True), name="web")
        break
