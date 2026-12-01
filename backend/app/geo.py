from math import asin, cos, radians, sin, sqrt


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    dlat, dlon = radians(lat2 - lat1), radians(lon2 - lon1)
    a = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon / 2) ** 2
    return 6371.0 * 2 * asin(sqrt(a))


def box(lat: float, lon: float, radius_km: float):
    """Грубая рамка для предфильтра в SQL (точное расстояние считаем после)."""
    dlat = radius_km / 111.0
    dlon = radius_km / (111.0 * max(cos(radians(lat)), 0.01))
    return lat - dlat, lat + dlat, lon - dlon, lon + dlon


# Приближённый часовой пояс по ближайшему крупному городу (ЕС и СНГ). Владелец площадки может уточнить его позже.
_CITY_TZ = [
    (38.72, -9.14, "Europe/Lisbon"), (40.42, -3.70, "Europe/Madrid"), (53.35, -6.26, "Europe/Dublin"), (51.51, -0.13, "Europe/London"),
    (48.86, 2.35, "Europe/Paris"), (52.37, 4.90, "Europe/Amsterdam"), (52.52, 13.40, "Europe/Berlin"), (41.90, 12.50, "Europe/Rome"),
    (48.21, 16.37, "Europe/Vienna"), (50.08, 14.44, "Europe/Prague"), (52.23, 21.01, "Europe/Warsaw"), (47.50, 19.04, "Europe/Budapest"),
    (59.33, 18.07, "Europe/Stockholm"), (55.68, 12.57, "Europe/Copenhagen"), (59.91, 10.75, "Europe/Oslo"), (60.17, 24.94, "Europe/Helsinki"),
    (59.44, 24.75, "Europe/Tallinn"), (56.95, 24.11, "Europe/Riga"), (54.69, 25.28, "Europe/Vilnius"), (44.43, 26.10, "Europe/Bucharest"),
    (42.70, 23.32, "Europe/Sofia"), (37.98, 23.73, "Europe/Athens"), (50.45, 30.52, "Europe/Kyiv"), (53.90, 27.57, "Europe/Minsk"),
    (47.01, 28.86, "Europe/Chisinau"), (54.71, 20.51, "Europe/Kaliningrad"), (55.75, 37.62, "Europe/Moscow"), (59.93, 30.34, "Europe/Moscow"),
    (53.20, 50.15, "Europe/Samara"), (56.84, 60.61, "Asia/Yekaterinburg"), (54.99, 73.37, "Asia/Omsk"), (55.03, 82.92, "Asia/Novosibirsk"),
    (56.01, 92.85, "Asia/Krasnoyarsk"), (52.29, 104.30, "Asia/Irkutsk"), (43.12, 131.89, "Asia/Vladivostok"), (41.72, 44.79, "Asia/Tbilisi"),
    (40.18, 44.51, "Asia/Yerevan"), (40.41, 49.87, "Asia/Baku"), (43.24, 76.95, "Asia/Almaty"), (51.17, 71.43, "Asia/Almaty"),
    (41.30, 69.24, "Asia/Tashkent"), (42.87, 74.59, "Asia/Bishkek"), (38.56, 68.79, "Asia/Dushanbe"), (37.95, 58.38, "Asia/Ashgabat"),
]


def guess_tz(lat: float, lon: float) -> str:
    return min(_CITY_TZ, key=lambda c: haversine_km(lat, lon, c[0], c[1]))[2]
