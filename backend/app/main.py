from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import models  # noqa: F401  (регистрирует таблицы)
from .config import settings
from .db import Base, engine
from .routers import admin, auth, catalog, requests

@asynccontextmanager
async def lifespan(_: FastAPI):
    if not settings.otp_dev_mode and settings.jwt_secret.startswith("dev-secret"):
        raise RuntimeError("На проде задайте JWT_SECRET (и OTP_DEV_MODE=0)")
    # SQLite (разработка, тесты): создаём таблицы сами. На PostgreSQL схема ведётся миграциями Alembic.
    if settings.database_url.startswith("sqlite"):
        Base.metadata.create_all(engine)
    yield


app = FastAPI(title="FitMeet API", version="0.1.0", description="Поиск тренера и площадки с трёхсторонним согласованием занятия", lifespan=lifespan)

app.add_middleware(CORSMiddleware, allow_origins=["*"] if settings.otp_dev_mode else [], allow_methods=["*"], allow_headers=["*"])

for r in (auth.router, catalog.router, requests.router, admin.router):
    app.include_router(r, prefix="/api/v1")


@app.get("/health")
def health():
    return {"status": "ok"}
