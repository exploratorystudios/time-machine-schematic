"""Agent-made things, kept in the app data dir and never in Austin's files: plots, entities, runs."""

import json
import threading
import time
import uuid
from pathlib import Path
from typing import Any

from .paths import data_dir

_lock = threading.Lock()


def _dir(kind: str) -> Path:
    d = data_dir() / "agent" / kind
    d.mkdir(parents=True, exist_ok=True)
    return d


def new_id(prefix: str) -> str:
    return f"{prefix}-{time.strftime('%Y%m%d-%H%M%S')}-{uuid.uuid4().hex[:6]}"


def save(kind: str, item: dict[str, Any]) -> dict[str, Any]:
    with _lock:
        path = _dir(kind) / f"{item['id']}.json"
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(item, ensure_ascii=False, indent=1), encoding="utf-8")
        tmp.replace(path)
    return item


def load(kind: str, item_id: str) -> dict[str, Any] | None:
    if "/" in item_id or "\\" in item_id or item_id.startswith("."):
        return None
    path = _dir(kind) / f"{item_id}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else None


def list_all(kind: str) -> list[dict[str, Any]]:
    out = []
    for p in _dir(kind).glob("*.json"):
        try:
            out.append(json.loads(p.read_text(encoding="utf-8")))
        except (OSError, json.JSONDecodeError):
            continue
    return sorted(out, key=lambda x: x.get("created", 0), reverse=True)
