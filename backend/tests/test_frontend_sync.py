import json
import re
from pathlib import Path

from app.delivery import TEXTS

WEB = Path(__file__).resolve().parents[2] / "web"


def test_notification_texts_in_frontend_match_backend():
    """web/js/notif_texts.js генерируется из delivery.TEXTS; без этого новые типы уведомлений показывались бы сырым ключом."""
    src = (WEB / "js" / "notif_texts.js").read_text()
    data = json.loads(re.search(r"NOTIF = (\{.*\});", src, re.S).group(1))
    expected = {k: {loc: list(v) for loc, v in d.items()} for k, d in TEXTS.items()}
    assert data == expected, "перегенерируйте web/js/notif_texts.js (см. web/README.md)"


def test_every_notification_type_has_an_icon_style():
    """Экран уведомлений сопоставляет тип с иконкой; новый тип без записи получил бы общую иконку-колокольчик."""
    src = (WEB / "js" / "screens" / "requests.js").read_text()
    styled = set(re.findall(r"\b([a-z_]+):\s*\['(?:ok|bad|warn|info)'", src))
    assert set(TEXTS) <= styled, f"нет стиля для: {sorted(set(TEXTS) - styled)}"
