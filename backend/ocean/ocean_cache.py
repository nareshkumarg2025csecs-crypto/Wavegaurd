"""Disk-backed cache with TTL and stale-on-error preservation.

Never fabricates replacement values or silently swaps data sources.
When an external provider fails, the last valid cached response is returned
with cached=True and its original fetched_at timestamp clearly marked.
"""
from __future__ import annotations

import hashlib
import json
import time
from pathlib import Path
from typing import Any, Dict, Optional

CACHE_DIR = Path(__file__).resolve().parent.parent / "ocean_cache_data"


class OceanCache:
    def __init__(self, cache_dir: Path | None = None) -> None:
        self.cache_dir = cache_dir or CACHE_DIR
        self.cache_dir.mkdir(parents=True, exist_ok=True)

    def _path(self, key: str) -> Path:
        digest = hashlib.sha256(key.encode("utf-8")).hexdigest()[:24]
        return self.cache_dir / f"{digest}.json"

    def get(self, key: str, ttl_sec: int = 1800, allow_stale: bool = False) -> Optional[Dict[str, Any]]:
        path = self._path(key)
        if not path.exists():
            return None
        try:
            wrapper = json.loads(path.read_text(encoding="utf-8"))
            age = time.time() - float(wrapper.get("stored_epoch", 0))
            is_fresh = age <= ttl_sec
            if not is_fresh and not allow_stale:
                return None
            payload = dict(wrapper.get("payload", {}))
            payload["cached"] = True
            payload["cache_age_seconds"] = round(age, 1)
            payload["cache_stale"] = not is_fresh
            payload["cached_at"] = wrapper.get("stored_at")
            return payload
        except Exception:
            return None

    def set(self, key: str, payload: Dict[str, Any], stored_at: str) -> None:
        path = self._path(key)
        wrapper = {
            "key": key,
            "stored_epoch": time.time(),
            "stored_at": stored_at,
            "payload": payload,
        }
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(wrapper, ensure_ascii=False), encoding="utf-8")
        tmp.replace(path)
