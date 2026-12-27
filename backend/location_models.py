"""Persistent SQLite location history store (never stores raw BSSIDs publicly)."""
from __future__ import annotations

import math
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional

ALLOWED_SOURCES = ("WIFI_GEOLOCATION", "IP_GEOLOCATION", "MANUAL_REFERENCE", "SIMULATED")
ALLOWED_CONFIDENCE = ("HIGH_CONFIDENCE", "MEDIUM_CONFIDENCE", "LOW_CONFIDENCE", "UNAVAILABLE")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def haversine_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance between two lat/lng coordinates in meters."""
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


class LocationDatabase:
    def __init__(self, db_path: Optional[str] = None) -> None:
        default_path = Path(__file__).resolve().parent / "waveguard_locations.db"
        self.db_path = str(db_path or os.getenv("LOCATION_DB_PATH") or default_path)
        Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        self.init_schema()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.db_path, timeout=10.0)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
        finally:
            conn.close()

    def init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS device_locations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    device_id TEXT NOT NULL,
                    latitude REAL,
                    longitude REAL,
                    accuracy_m REAL,
                    source TEXT NOT NULL CHECK (source IN ('WIFI_GEOLOCATION','IP_GEOLOCATION','MANUAL_REFERENCE','SIMULATED')),
                    ap_count INTEGER NOT NULL DEFAULT 0,
                    confidence TEXT NOT NULL CHECK (confidence IN ('HIGH_CONFIDENCE','MEDIUM_CONFIDENCE','LOW_CONFIDENCE','UNAVAILABLE')),
                    status TEXT NOT NULL,
                    diagnostic_message TEXT NOT NULL DEFAULT '',
                    jump_flagged INTEGER NOT NULL DEFAULT 0,
                    timestamp TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_device_locations_device_ts
                ON device_locations (device_id, timestamp DESC, id DESC)
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS locate_requests (
                    device_id TEXT PRIMARY KEY,
                    requested_at TEXT NOT NULL,
                    status TEXT NOT NULL
                )
                """
            )
            conn.commit()

    def insert_location(
        self,
        *,
        device_id: str,
        latitude: Optional[float],
        longitude: Optional[float],
        accuracy_m: Optional[float],
        source: str,
        ap_count: int,
        confidence: str,
        status: str,
        diagnostic_message: str = "",
        jump_flagged: bool = False,
        timestamp: Optional[str] = None,
    ) -> Dict[str, Any]:
        if source not in ALLOWED_SOURCES:
            raise ValueError(f"Unsupported location source: {source}")
        if confidence not in ALLOWED_CONFIDENCE:
            raise ValueError(f"Unsupported confidence level: {confidence}")

        ts = timestamp or utc_now_iso()
        created = utc_now_iso()
        with self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO device_locations (
                    device_id, latitude, longitude, accuracy_m, source,
                    ap_count, confidence, status, diagnostic_message,
                    jump_flagged, timestamp, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    device_id,
                    latitude,
                    longitude,
                    accuracy_m,
                    source,
                    int(ap_count),
                    confidence,
                    status,
                    diagnostic_message[:400],
                    1 if jump_flagged else 0,
                    ts,
                    created,
                ),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM device_locations WHERE id = ?", (cur.lastrowid,)).fetchone()
            return self._row_to_public_dict(row)

    def get_latest_valid_location(self, device_id: str, stale_after_sec: int = 300) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT * FROM device_locations
                WHERE device_id = ? AND latitude IS NOT NULL AND longitude IS NOT NULL
                ORDER BY timestamp DESC, id DESC
                LIMIT 1
                """,
                (device_id,),
            ).fetchone()
            if not row:
                return None
            return self._row_to_public_dict(row, stale_after_sec=stale_after_sec)

    def get_latest_attempt(self, device_id: str, stale_after_sec: int = 300) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT * FROM device_locations
                WHERE device_id = ?
                ORDER BY timestamp DESC, id DESC
                LIMIT 1
                """,
                (device_id,),
            ).fetchone()
            if not row:
                return None
            return self._row_to_public_dict(row, stale_after_sec=stale_after_sec)

    def get_location_history(self, device_id: str, limit: int = 50, valid_only: bool = True) -> List[Dict[str, Any]]:
        limit = max(1, min(200, int(limit)))
        with self._connect() as conn:
            if valid_only:
                rows = conn.execute(
                    """
                    SELECT * FROM device_locations
                    WHERE device_id = ? AND latitude IS NOT NULL AND longitude IS NOT NULL
                    ORDER BY timestamp DESC, id DESC
                    LIMIT ?
                    """,
                    (device_id, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT * FROM device_locations
                    WHERE device_id = ?
                    ORDER BY timestamp DESC, id DESC
                    LIMIT ?
                    """,
                    (device_id, limit),
                ).fetchall()

        results = [self._row_to_public_dict(r) for r in rows]
        # Attach movement distance between consecutive valid observations
        for i in range(len(results) - 1):
            curr, prev = results[i], results[i + 1]
            if (
                curr["latitude"] is not None
                and prev["latitude"] is not None
                and curr["longitude"] is not None
                and prev["longitude"] is not None
            ):
                curr["distance_from_prev_m"] = round(
                    haversine_meters(prev["latitude"], prev["longitude"], curr["latitude"], curr["longitude"]),
                    1,
                )
            else:
                curr["distance_from_prev_m"] = None
        if results:
            results[-1]["distance_from_prev_m"] = None
        return results

    def set_locate_request(self, device_id: str, status: str = "PENDING") -> Dict[str, Any]:
        ts = utc_now_iso()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO locate_requests (device_id, requested_at, status)
                VALUES (?, ?, ?)
                ON CONFLICT(device_id) DO UPDATE SET requested_at=excluded.requested_at, status=excluded.status
                """,
                (device_id, ts, status),
            )
            conn.commit()
        return {"device_id": device_id, "requested_at": ts, "status": status}

    def upsert_device(self, device_id: str, name: Optional[str] = None, status: str = "online") -> None:
        return None

    def list_devices_with_latest_location(self, stale_after_sec: int = 300) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT DISTINCT device_id FROM device_locations ORDER BY device_id").fetchall()
        return [
            {
                "device_id": r["device_id"],
                "name": f"WaveGuard ({r['device_id']})",
                "status": "online",
                "last_seen": None,
                "location": self.get_latest_valid_location(r["device_id"], stale_after_sec=stale_after_sec),
            }
            for r in rows
        ]

    @staticmethod
    def _row_to_public_dict(row: sqlite3.Row, stale_after_sec: int = 300) -> Dict[str, Any]:
        ts_str = row["timestamp"]
        is_stale = False
        try:
            dt = datetime.fromisoformat(ts_str.replace("Z", "+00:00"))
            age_sec = max(0.0, (datetime.now(timezone.utc) - dt).total_seconds())
            is_stale = age_sec > stale_after_sec
        except ValueError:
            age_sec = None
            is_stale = True

        return {
            "id": row["id"],
            "device_id": row["device_id"],
            "latitude": row["latitude"],
            "longitude": row["longitude"],
            "accuracy_m": row["accuracy_m"],
            "source": row["source"],
            "ap_count": row["ap_count"],
            "confidence": row["confidence"],
            "status": row["status"],
            "diagnostic_message": row["diagnostic_message"],
            "jump_flagged": bool(row["jump_flagged"]),
            "timestamp": ts_str,
            "age_seconds": round(age_sec, 1) if age_sec is not None else None,
            "is_stale": is_stale,
        }
