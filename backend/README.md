# FitMeet API

Бэкенд приложения для поиска тренера и площадки. Спортсмен, тренер и площадка согласуют занятие, и оно появляется в расписании всех троих.

FastAPI, SQLAlchemy 2, Alembic, PostgreSQL (в разработке работает и SQLite), JWT.

## Разработка

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -m pytest -q                 # тесты на SQLite
.venv/bin/uvicorn app.main:app --reload       # http://localhost:8000/docs
```

В dev-режиме (`OTP_DEV_MODE=1`, по умолчанию) код из SMS возвращается в ответе `/auth/otp/request`. Админом становится номер из `ADMIN_PHONES`.

Те же тесты на PostgreSQL (там работают блокировки `FOR UPDATE`):

```bash
docker run -d --name fm-pg -e POSTGRES_PASSWORD=t -e POSTGRES_DB=fm -p 55432:5432 postgres:16
TEST_DATABASE_URL=postgresql+psycopg://postgres:t@localhost:55432/fm .venv/bin/python -m pytest -q
```

Фронтенд лежит в `../web` и раздаётся этим же сервером на `/`, API на `/api/v1`. Демо-данные: `python scripts/seed_demo.py http://localhost:8000`.

## Запуск (PostgreSQL, три контейнера)

```bash
cp .env.example .env    # задайте JWT_SECRET, пароль БД, ключи SMS/почты/push
docker compose up --build
```

Поднимаются `db`, `api` (сначала `alembic upgrade head`) и `worker`. Без настроенного SMS-провайдера вход на проде вернёт 503, так задумано: код никогда не показывается в ответе вне dev-режима.

## Миграции

```bash
.venv/bin/alembic revision --autogenerate -m "что изменилось"
.venv/bin/alembic upgrade head
```

## Согласование заявки

`sent → trainer_agreed → venue_agreed → confirmed`. Тренер может предложить другое время (`counter`), спортсмен принимает или отказывает. Бесплатная уличная площадка шаг площадки пропускает. Без ответа 24 часа заявка получает `expired`. Серия занятий согласуется один раз, а каждую дату можно отменить отдельно (`late_cancel`, если до начала меньше 24 часов). Логика в `app/workflow.py`, тесты в `tests/test_flow.py`.

## Уведомления

Каждое событие пишется в таблицу `notifications`: это лента в приложении. Воркер (`python -m app.jobs`, раз в минуту) отправляет копию по каналам пользователя (`notif_channels`: `push`, `email`) на его языке (ru, en, de). Сбой одного канала не мешает другому, неудачная отправка повторяется до 3 раз. Отозванные push-подписки удаляются автоматически. Telegram не используется. Код в `app/delivery.py`, тесты в `tests/test_delivery.py`.

Web Push: фронтенд берёт публичный ключ из `GET /push/public-key`, подписывается через Service Worker и отправляет подписку в `POST /me/push-subscription`.

## Что осталось до продакшена

- Фото площадок и тренеров (нужно S3-совместимое хранилище).
- PostGIS вместо рамки и haversine, когда каталог вырастет (сейчас хватает до нескольких тысяч записей).
- Реальные ключи Twilio, SMTP и VAPID в `.env` и проверка доставки на настоящем телефоне.
- Оплата и комиссия (фаза 2 по ТЗ).
