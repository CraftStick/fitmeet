"""Фоновый воркер: закрывает просроченные заявки, помечает проведённые занятия, рассылает push и e-mail.

    python -m app.jobs          # бесконечный цикл, раз в JOBS_INTERVAL_SEC (по умолчанию 60)
    python -m app.jobs --once   # один проход (для cron)
"""
import logging
import os
import sys
import time

from .db import SessionLocal
from .delivery import deliver_pending
from .workflow import expire_stale, mark_done

log = logging.getLogger("fitmeet.jobs")


def run_once() -> dict:
    with SessionLocal() as db:
        result = {"expired": expire_stale(db), "done": mark_done(db)}
        db.commit()
        result.update(deliver_pending(db))
        db.commit()
    return result


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    if "--once" in sys.argv:
        print(run_once())
        return
    interval = int(os.getenv("JOBS_INTERVAL_SEC", "60"))
    while True:
        try:
            log.info("jobs: %s", run_once())
        except Exception:  # noqa: BLE001: воркер не должен падать из-за одной ошибки
            log.exception("jobs failed")
        time.sleep(interval)


if __name__ == "__main__":
    main()
