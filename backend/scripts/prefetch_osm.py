"""Заранее загружает площадки из OpenStreetMap для крупных городов, чтобы показ не ждал медленный Overpass.

Запуск (из папки backend, с теми же переменными окружения, что у сервера, в первую очередь DATABASE_URL):
    DATABASE_URL=sqlite:////tmp/fitmeet-local.db DEMO_MODE=1 .venv/bin/python scripts/prefetch_osm.py
    ... scripts/prefetch_osm.py berlin moscow    # только выбранные города
Публичный Overpass отвечает 15-50 секунд на запрос, поэтому скрипт лучше оставить работать в фоне.
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import osm  # noqa: E402
from app.db import SessionLocal  # noqa: E402

CITIES = {
    "berlin": (52.52, 13.405), "munich": (48.137, 11.575), "hamburg": (53.551, 9.994), "vienna": (48.208, 16.373),
    "moscow": (55.751, 37.617), "spb": (59.934, 30.336), "minsk": (53.904, 27.561), "kyiv": (50.450, 30.523),
    "almaty": (43.238, 76.945), "tbilisi": (41.716, 44.783), "yerevan": (40.179, 44.499),
}


def run(name: str, lat: float, lon: float) -> None:
    for attempt in range(6):
        with SessionLocal() as db:
            try:
                r = osm.sync_area(db, lat, lon, osm.MAX_RADIUS_KM)
            except osm.OsmError as e:
                print(f"  {name}: ошибка Overpass ({e}), пауза и повтор", flush=True)
                time.sleep(20)
                continue
        print(f"  {name}: загружено объектов {r['imported']}, квадратов {r['tiles']}", flush=True)
        if r["tiles"] == 0:
            return


if __name__ == "__main__":
    names = [a.lower() for a in sys.argv[1:]] or list(CITIES)
    for n in names:
        if n not in CITIES:
            sys.exit(f"Неизвестный город {n}. Доступно: {', '.join(CITIES)}")
        print(n, flush=True)
        run(n, *CITIES[n])
