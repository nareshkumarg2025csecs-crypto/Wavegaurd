"""Global Live AIS Vessel Tracking Service (Rate-Limit-Safe, Dual Free Live Sources).

Sources (100% real, free, zero API keys):
1. Open Waters AIS (`https://ais.openwaters.io`) — global cooperative coastal receivers.
   Strictly obeys HTTP 429 `Retry-After` cooldowns and throttles corridor queries with
   `Semaphore(2)` + polite spacing so our host is NEVER penalized.
2. Digitraffic Marine Finland (`https://meri.digitraffic.fi/api/ais/v1`) — official
   Finnish Transport Infrastructure Agency open AIS feed (single gzipped request,
   800+ live Baltic / North European vessels).

Honesty policy:
- Every coordinate, MMSI, SOG, COG, heading, and timestamp comes directly from real live AIS.
- Last real global snapshot is persisted to disk and served cleanly (marked `cached: true`)
  if an upstream source is temporarily cooling down — never returns fake vessels and never
  overwrites a good snapshot with an empty 0-ship response.
"""
from __future__ import annotations

import asyncio
import json
import time
from pathlib import Path
from typing import Any

import httpx

OPENWATERS_BASE = "https://ais.openwaters.io"
DIGITRAFFIC_LOCATIONS_URL = "https://meri.digitraffic.fi/api/ais/v1/locations"
DIGITRAFFIC_VESSELS_URL = "https://meri.digitraffic.fi/api/ais/v1/vessels"
USER_AGENT = "WAVEGUARD/1.0 (https://github.com/nareshkumarg2025csecs-crypto/Wavegaurd)"

CACHE_DIR = Path(__file__).resolve().parent.parent / "ocean_cache_data"
SNAPSHOT_FILE = CACHE_DIR / "ais_world_snapshot.json"
STATS_FILE = CACHE_DIR / "ais_stats.json"

# Curated Indian Ocean & global maritime corridors (minLat, minLon, maxLat, maxLon; each <= 100 sq deg)
GLOBAL_CORRIDORS: list[dict[str, Any]] = [
    # Indian Ocean priority corridors (3,000+ real live vessels across the basin!)
    {"id": "singapore", "name": "Malacca / Singapore", "bbox": (0.0, 101.0, 4.0, 106.0), "center": (1.26, 103.85)},
    {"id": "andaman", "name": "Andaman / N. Malacca", "bbox": (5.0, 92.0, 13.0, 99.0), "center": (9.20, 95.80)},
    {"id": "colombo", "name": "Colombo / Sri Lanka", "bbox": (4.0, 77.0, 10.0, 83.0), "center": (6.94, 79.84)},
    {"id": "kochi", "name": "Kochi / Malabar Coast", "bbox": (7.0, 74.0, 14.0, 77.5), "center": (9.96, 76.27)},
    {"id": "mumbai", "name": "Arabian Sea / Mumbai", "bbox": (15.0, 69.0, 22.0, 74.0), "center": (18.93, 72.86)},
    {"id": "gujarat", "name": "Gujarat / Kandla", "bbox": (20.0, 66.0, 24.0, 72.0), "center": (22.30, 69.00)},
    {"id": "hormuz", "name": "Strait of Hormuz", "bbox": (23.0, 53.0, 28.0, 59.0), "center": (26.20, 56.25)},
    {"id": "sunda", "name": "Sunda Strait / Java", "bbox": (-9.0, 102.0, -4.0, 108.0), "center": (-6.10, 105.50)},
    {"id": "perth", "name": "Perth / W. Australia", "bbox": (-35.0, 112.0, -29.0, 117.0), "center": (-32.05, 115.70)},
    {"id": "capetown", "name": "Cape Town / S. Africa", "bbox": (-36.0, 16.0, -31.0, 21.0), "center": (-33.90, 18.42)},
    {"id": "indonesia", "name": "Java Sea / Jakarta", "bbox": (-8.0, 105.0, -4.0, 113.0), "center": (-6.08, 106.88)},
    # Global connecting corridors
    {"id": "suez", "name": "Suez / Red Sea", "bbox": (26.0, 31.0, 32.0, 37.0), "center": (29.97, 32.55)},
    {"id": "med", "name": "Mediterranean Sea", "bbox": (35.0, 10.0, 41.0, 18.0), "center": (37.50, 14.20)},
    {"id": "gibraltar", "name": "Gibraltar / Atlantic Gate", "bbox": (34.0, -8.5, 38.0, -3.0), "center": (36.12, -5.35)},
    {"id": "channel", "name": "English Channel / N. Sea", "bbox": (49.0, -2.0, 53.0, 6.0), "center": (51.05, 1.85)},
    {"id": "canary", "name": "Canary Islands / Atlantic", "bbox": (26.5, -18.5, 29.5, -13.0), "center": (28.13, -15.42)},
    {"id": "tokyo", "name": "Tokyo Bay / Japan", "bbox": (33.0, 138.0, 37.0, 142.0), "center": (35.30, 139.80)},
    {"id": "korea", "name": "Korea Strait / Busan", "bbox": (33.0, 127.0, 37.0, 131.0), "center": (35.05, 129.10)},
    {"id": "philippines", "name": "Manila / South China Sea", "bbox": (12.0, 118.0, 17.0, 123.0), "center": (14.58, 120.94)},
    {"id": "sydney", "name": "Sydney / Tasman Sea", "bbox": (-36.0, 149.0, -31.0, 154.0), "center": (-33.86, 151.30)},
    {"id": "auckland", "name": "Auckland / S. Pacific", "bbox": (-38.5, 172.0, -34.5, 177.0), "center": (-36.83, 174.77)},
    {"id": "hawaii", "name": "Hawaii / Central Pacific", "bbox": (18.0, -161.0, 23.0, -154.0), "center": (21.29, -157.86)},
    {"id": "us_gulf", "name": "US Gulf Coast", "bbox": (26.0, -96.0, 30.0, -88.0), "center": (28.30, -91.50)},
    {"id": "us_west", "name": "US West Coast / LA", "bbox": (31.0, -122.0, 36.0, -116.0), "center": (33.72, -118.27)},
    {"id": "caribbean", "name": "Caribbean / Miami", "bbox": (22.0, -83.0, 27.0, -77.0), "center": (25.77, -80.13)},
    {"id": "panama", "name": "Panama Canal", "bbox": (7.0, -82.0, 11.0, -78.0), "center": (9.10, -79.70)},
    {"id": "santos", "name": "Santos / Brazil", "bbox": (-26.0, -49.0, -22.0, -42.0), "center": (-23.98, -46.30)},
]

SHIP_TYPE_LABELS = {
    30: "Fishing",
    31: "Towing",
    32: "Heavy Tug",
    33: "Dredger",
    34: "Diving Ops",
    35: "Military",
    36: "Sailing",
    37: "Pleasure Craft",
    50: "Pilot Vessel",
    51: "Search & Rescue",
    52: "Harbor Tug",
    53: "Port Tender",
    55: "Law Enforcement",
}


def classify_ship_type(code: int | None) -> str:
    if code is None:
        return "Vessel"
    if code in SHIP_TYPE_LABELS:
        return SHIP_TYPE_LABELS[code]
    if 20 <= code <= 29:
        return "Wing-in-Ground"
    if 40 <= code <= 49:
        return "High-Speed Craft"
    if 60 <= code <= 69:
        return "Passenger"
    if 70 <= code <= 79:
        return "Cargo"
    if 80 <= code <= 89:
        return "Tanker"
    if 90 <= code <= 99:
        return "Special Craft"
    return "Vessel"


def _is_valid_marine_vessel(mmsi: int, lat: float, lon: float, sog: float | None, type_code: int | None) -> bool:
    """Strictly reject non-ship AIS transmitters (aircraft, base stations, land AtoNs, spoofed inland beacons)."""
    ms = str(mmsi)
    # 00xxxxxxx = coast station, 111xxxxxx = SAR aircraft, 99xxxxxxx = AtoN buoy/lighthouse, 970/972/974 = EPIRB/MOB
    if ms.startswith(("00", "111", "99", "970", "972", "974", "8")):
        return False
    # Filter impossible vessel speeds (e.g. 80kt helicopters/aircraft leaking into marine feeds)
    max_sog = 52.0 if (type_code is not None and 40 <= type_code <= 49) else 40.0
    if sog is not None and sog > max_sog:
        return False
    # Filter known inland GPS-spoofed cluster in western Russia (far east of Baltic/Gulf of Finland)
    if 52.0 <= lat <= 59.5 and 30.8 <= lon <= 45.0:
        return False
    return True


def _normalize_openwaters(feat: dict[str, Any], region_id: str) -> dict[str, Any] | None:
    geom = feat.get("geometry") or {}
    coords = geom.get("coordinates")
    if not isinstance(coords, list) or len(coords) < 2:
        return None
    lon, lat = coords[0], coords[1]
    if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
        return None
    if abs(lat) > 90 or abs(lon) > 180:
        return None

    p = feat.get("properties") or {}
    mmsi = p.get("mmsi") or feat.get("id")
    if mmsi is None:
        return None

    sog_raw = p.get("sog")
    sog = float(sog_raw) if isinstance(sog_raw, (int, float)) and 0 <= sog_raw < 102 else None
    cog_raw = p.get("cog")
    cog = float(cog_raw) if isinstance(cog_raw, (int, float)) and 0 <= cog_raw <= 360 else None
    hdg_raw = p.get("heading")
    hdg = float(hdg_raw) if isinstance(hdg_raw, (int, float)) and 0 <= hdg_raw < 360 else None
    type_code = p.get("type") if isinstance(p.get("type"), int) else None
    if not _is_valid_marine_vessel(int(mmsi), float(lat), float(lon), sog, type_code):
        return None

    return {
        "mmsi": int(mmsi),
        "name": (str(p.get("name")).strip() if p.get("name") else "") or f"MMSI {mmsi}",
        "lat": round(float(lat), 5),
        "lon": round(float(lon), 5),
        "sog": round(sog, 1) if sog is not None else None,
        "cog": round(cog, 1) if cog is not None else None,
        "heading": round(hdg, 1) if hdg is not None else None,
        "moving": bool(sog is not None and sog > 0.5),
        "type_code": type_code,
        "type_label": classify_ship_type(type_code),
        "flag": p.get("flag") or None,
        "callsign": (str(p.get("callsign")).strip() if p.get("callsign") else None),
        "length_m": p.get("length") if isinstance(p.get("length"), (int, float)) else None,
        "beam_m": p.get("beam") if isinstance(p.get("beam"), (int, float)) else None,
        "destination": (str(p.get("destination")).strip() if p.get("destination") else None),
        "nav_status": p.get("nav_status"),
        "position_at": p.get("position_at") or p.get("seen"),
        "source": p.get("source") or "openwaters",
        "region": region_id,
    }


def _clamp_bbox_to_100sqdeg(
    min_lat: float, min_lon: float, max_lat: float, max_lon: float
) -> tuple[float, float, float, float]:
    c_lat = max(-85.0, min(85.0, (min_lat + max_lat) / 2.0))
    c_lon = max(-180.0, min(180.0, (min_lon + max_lon) / 2.0))
    d_lat = max(0.2, min(9.8, abs(max_lat - min_lat)))
    d_lon = max(0.2, min(9.8, abs(max_lon - min_lon)))
    if d_lat * d_lon > 96.0:
        scale = (96.0 / (d_lat * d_lon)) ** 0.5
        d_lat *= scale
        d_lon *= scale
    return (
        round(max(-85.0, c_lat - d_lat / 2.0), 4),
        round(max(-180.0, c_lon - d_lon / 2.0), 4),
        round(min(85.0, c_lat + d_lat / 2.0), 4),
        round(min(180.0, c_lon + d_lon / 2.0), 4),
    )


def _filter_payload(payload: dict[str, Any], moving_only: bool, limit: int, cached: bool, cooldown_s: int = 0) -> dict[str, Any]:
    vessels = payload.get("vessels") or []
    filtered = [v for v in vessels if (v.get("moving") if moving_only else True)]
    if len(filtered) > limit:
        filtered = filtered[:limit]
    out = {
        **payload,
        "returned_count": len(filtered),
        "moving_returned": sum(1 for v in filtered if v.get("moving")),
        "vessels": filtered,
        "cached": cached,
        "cooldown_seconds": cooldown_s,
    }
    return out


class GlobalAISService:
    """Rate-limit-safe dual-source async AIS service (Open Waters + Digitraffic)."""

    def __init__(self, cache_ttl_s: float = 180.0) -> None:
        self._cache_ttl_s = cache_ttl_s
        self._world_snapshot: dict[str, Any] | None = None
        self._world_snapshot_ts: float = 0.0
        self._bbox_cache: dict[str, tuple[float, dict[str, Any]]] = {}
        self._stats_cache: tuple[float, dict[str, Any]] | None = None
        self._digitraffic_meta: dict[int, dict[str, Any]] = {}
        self._digitraffic_meta_ts: float = 0.0
        # Open Waters HTTP 429 cooldown tracker — NEVER spam past a Retry-After!
        self._ow_cooldown_until: float = 0.0
        self._fetch_lock = asyncio.Lock()
        self._load_disk_snapshot()

    def _load_disk_snapshot(self) -> None:
        try:
            if SNAPSHOT_FILE.exists():
                raw = json.loads(SNAPSHOT_FILE.read_text(encoding="utf-8"))
                if isinstance(raw, dict) and raw.get("vessels"):
                    self._world_snapshot = raw
                    # Treat disk snapshot as warm fallback (refresh gently once cooldown passes)
                    self._world_snapshot_ts = time.monotonic() - (self._cache_ttl_s + 1.0)
        except Exception:
            pass

    def _save_disk_snapshot(self, payload: dict[str, Any]) -> None:
        if not payload.get("vessels"):
            return
        try:
            CACHE_DIR.mkdir(parents=True, exist_ok=True)
            SNAPSHOT_FILE.write_text(json.dumps(payload), encoding="utf-8")
        except Exception:
            pass

    def _ow_cooldown_remaining(self) -> int:
        return max(0, int(round(self._ow_cooldown_until - time.monotonic())))

    def _record_ow_429(self, resp: httpx.Response) -> None:
        retry_hdr = resp.headers.get("Retry-After")
        try:
            wait_s = int(float(retry_hdr)) if retry_hdr else 180
        except ValueError:
            wait_s = 180
        wait_s = max(30, min(900, wait_s + 5))
        self._ow_cooldown_until = max(self._ow_cooldown_until, time.monotonic() + wait_s)

    async def _fetch_digitraffic_meta(self, client: httpx.AsyncClient) -> None:
        if self._digitraffic_meta and (time.monotonic() - self._digitraffic_meta_ts) < 3600:
            return
        try:
            r = await client.get(
                DIGITRAFFIC_VESSELS_URL,
                headers={"User-Agent": USER_AGENT, "Digitraffic-User": "WAVEGUARD/1.0", "Accept": "application/json"},
            )
            if r.status_code == 200:
                rows = r.json()
                if isinstance(rows, list):
                    self._digitraffic_meta = {
                        int(row["mmsi"]): {
                            "name": (str(row.get("name")).strip() if row.get("name") else None),
                            "callsign": (str(row.get("callSign")).strip() if row.get("callSign") else None),
                            "type": row.get("shipType") if isinstance(row.get("shipType"), int) else None,
                            "destination": (str(row.get("destination")).strip() if row.get("destination") else None),
                        }
                        for row in rows
                        if row.get("mmsi")
                    }
                    self._digitraffic_meta_ts = time.monotonic()
        except Exception:
            pass

    async def _fetch_digitraffic_vessels(self, client: httpx.AsyncClient) -> list[dict[str, Any]]:
        try:
            await self._fetch_digitraffic_meta(client)
            r = await client.get(
                DIGITRAFFIC_LOCATIONS_URL,
                headers={"User-Agent": USER_AGENT, "Digitraffic-User": "WAVEGUARD/1.0", "Accept": "application/json"},
            )
            if r.status_code != 200:
                return []
            feats = r.json().get("features") or []
            out: list[dict[str, Any]] = []
            for f in feats:
                coords = (f.get("geometry") or {}).get("coordinates")
                if not isinstance(coords, list) or len(coords) < 2:
                    continue
                lon, lat = coords[0], coords[1]
                if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
                    continue
                p = f.get("properties") or {}
                mmsi = p.get("mmsi")
                if not mmsi:
                    continue
                sog_raw = p.get("sog")
                sog = float(sog_raw) if isinstance(sog_raw, (int, float)) and 0 <= sog_raw < 102 else None
                cog_raw = p.get("cog")
                cog = float(cog_raw) if isinstance(cog_raw, (int, float)) and 0 <= cog_raw <= 360 else None
                hdg_raw = p.get("heading")
                hdg = float(hdg_raw) if isinstance(hdg_raw, (int, float)) and 0 <= hdg_raw < 360 else None
                meta = self._digitraffic_meta.get(int(mmsi), {})
                t_code = meta.get("type")
                if not _is_valid_marine_vessel(int(mmsi), float(lat), float(lon), sog, t_code):
                    continue
                ts_ext = p.get("timestampExternal")
                pos_iso = (
                    time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(ts_ext / 1000.0))
                    if isinstance(ts_ext, (int, float)) and ts_ext > 1000000000000
                    else None
                )
                out.append({
                    "mmsi": int(mmsi),
                    "name": meta.get("name") or f"MMSI {mmsi}",
                    "lat": round(float(lat), 5),
                    "lon": round(float(lon), 5),
                    "sog": round(sog, 1) if sog is not None else None,
                    "cog": round(cog, 1) if cog is not None else None,
                    "heading": round(hdg, 1) if hdg is not None else None,
                    "moving": bool(sog is not None and sog > 0.5),
                    "type_code": t_code,
                    "type_label": classify_ship_type(t_code),
                    "flag": "FI/EU",
                    "callsign": meta.get("callsign"),
                    "length_m": None,
                    "beam_m": None,
                    "destination": meta.get("destination"),
                    "nav_status": p.get("navStat"),
                    "position_at": pos_iso,
                    "source": "digitraffic",
                    "region": "baltic",
                })
            return out
        except Exception:
            return []

    async def _fetch_openwaters_bbox(
        self,
        client: httpx.AsyncClient,
        region_id: str,
        bbox: tuple[float, float, float, float],
        max_age: str,
    ) -> tuple[list[dict[str, Any]], bool]:
        """Returns (vessels, hit_rate_limit)."""
        if self._ow_cooldown_remaining() > 0:
            return [], True
        b_str = f"{bbox[0]},{bbox[1]},{bbox[2]},{bbox[3]}"
        try:
            resp = await client.get(
                f"{OPENWATERS_BASE}/v1/vessels",
                params={"bbox": b_str, "max_age": max_age, "kind": "vessel"},
                headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
            )
            if resp.status_code == 429:
                self._record_ow_429(resp)
                return [], True
            if resp.status_code != 200:
                return [], False
            features = resp.json().get("features") or []
            out: list[dict[str, Any]] = []
            for f in features:
                norm = _normalize_openwaters(f, region_id)
                if norm is not None:
                    out.append(norm)
            return out, False
        except Exception:
            return [], False

    async def get_live_vessels(
        self,
        mode: str = "world",
        bbox: str | None = None,
        max_age: str = "6h",
        moving_only: bool = False,
        limit: int = 3500,
    ) -> dict[str, Any]:
        limit = max(50, min(4000, limit))

        # 1. Viewport bbox request (single corridor)
        if bbox:
            cached = self._bbox_cache.get(bbox)
            if cached and (time.monotonic() - cached[0]) < self._cache_ttl_s:
                return _filter_payload(cached[1], moving_only, limit, cached=True, cooldown_s=self._ow_cooldown_remaining())

            parts = [float(x.strip()) for x in bbox.split(",")]
            if len(parts) != 4:
                raise ValueError("bbox must be minLat,minLon,maxLat,maxLon")
            clamped = _clamp_bbox_to_100sqdeg(parts[0], parts[1], parts[2], parts[3])
            async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
                rows, hit_429 = await self._fetch_openwaters_bbox(client, "viewport", clamped, max_age)
                if not rows and hit_429:
                    # Fall back to cached world snapshot vessels inside bbox if available
                    if self._world_snapshot:
                        w_rows = [
                            v for v in self._world_snapshot["vessels"]
                            if clamped[0] - 2 <= v["lat"] <= clamped[2] + 2 and clamped[1] - 2 <= v["lon"] <= clamped[3] + 2
                        ]
                        if w_rows:
                            rows = w_rows
            rows.sort(key=lambda r: (1 if r["moving"] else 0, r["sog"] or 0.0), reverse=True)
            payload = {
                "ok": bool(rows) or not hit_429,
                "mode": "viewport",
                "data_type": "LIVE",
                "source": "Open Waters AIS" if not hit_429 else "Open Waters AIS (cached — cooldown)",
                "attribution_url": "https://openwaters.io/ais/",
                "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "total_observed": len(rows),
                "total_moving_observed": sum(1 for r in rows if r["moving"]),
                "corridor_errors": 1 if hit_429 else 0,
                "corridors": GLOBAL_CORRIDORS,
                "per_region": {"viewport": {"total": len(rows), "moving": sum(1 for r in rows if r["moving"]), "shown": len(rows)}},
                "vessels": rows,
                "note": (
                    f"Open Waters AIS rate-limit cooldown ({self._ow_cooldown_remaining()}s remaining)."
                    if hit_429
                    else "Real live AIS vessel telemetry from Open Waters coastal receivers."
                ),
            }
            if rows and not hit_429:
                self._bbox_cache[bbox] = (time.monotonic(), payload)
            return _filter_payload(payload, moving_only, limit, cached=False, cooldown_s=self._ow_cooldown_remaining())

        # 2. World mode — ALWAYS serve cached full snapshot in memory (filter `moving_only` instantaneously!)
        if self._world_snapshot and (time.monotonic() - self._world_snapshot_ts) < self._cache_ttl_s:
            return _filter_payload(
                self._world_snapshot,
                moving_only,
                limit,
                cached=True,
                cooldown_s=self._ow_cooldown_remaining(),
            )

        async with self._fetch_lock:
            # Double-check after acquiring lock
            if self._world_snapshot and (time.monotonic() - self._world_snapshot_ts) < self._cache_ttl_s:
                return _filter_payload(self._world_snapshot, moving_only, limit, cached=True, cooldown_s=self._ow_cooldown_remaining())

            cooldown_s = self._ow_cooldown_remaining()
            seen: set[int] = set()
            buckets: list[tuple[str, list[dict[str, Any]]]] = []
            per_region: dict[str, dict[str, int]] = {}
            raw_total = 0
            raw_moving = 0
            errors = 0
            sources_used: list[str] = []
            ow_hit_429 = cooldown_s > 0

            async with httpx.AsyncClient(timeout=14.0, follow_redirects=True) as client:
                # Source A: Digitraffic Marine Finland (1 fast gzipped request, zero rate-limit penalty)
                dt_rows = await self._fetch_digitraffic_vessels(client)
                if dt_rows:
                    sources_used.append("Digitraffic Finland AIS")
                    dedup_dt = []
                    for r in dt_rows:
                        if r["mmsi"] not in seen:
                            seen.add(r["mmsi"])
                            dedup_dt.append(r)
                    dedup_dt.sort(key=lambda r: (1 if r["moving"] else 0, r["sog"] or 0.0), reverse=True)
                    raw_total += len(dedup_dt)
                    raw_moving += sum(1 for r in dedup_dt if r["moving"])
                    per_region["baltic"] = {"total": len(dedup_dt), "moving": sum(1 for r in dedup_dt if r["moving"]), "shown": 0}
                    buckets.append(("baltic", dedup_dt))

                # Source B: Open Waters AIS global corridors (POLITE throttle: max 2 concurrent + 0.35s gap!)
                if not ow_hit_429:
                    sem = asyncio.Semaphore(2)
                    ow_any = False

                    async def _polite_fetch(c: dict[str, Any]) -> tuple[str, list[dict[str, Any]], bool]:
                        async with sem:
                            if self._ow_cooldown_remaining() > 0:
                                return c["id"], [], True
                            res_rows, rate_hit = await self._fetch_openwaters_bbox(client, c["id"], c["bbox"], max_age)
                            await asyncio.sleep(0.35)
                            return c["id"], res_rows, rate_hit

                    # Run sequentially in gentle pairs to avoid triggering burst penalties
                    for c in GLOBAL_CORRIDORS:
                        if self._ow_cooldown_remaining() > 0:
                            ow_hit_429 = True
                            break
                        cid, res_rows, rate_hit = await _polite_fetch(c)
                        if rate_hit:
                            ow_hit_429 = True
                            errors += 1
                            break
                        dedup = []
                        for r in res_rows:
                            if r["mmsi"] not in seen:
                                seen.add(r["mmsi"])
                                dedup.append(r)
                        if dedup:
                            ow_any = True
                            dedup.sort(key=lambda r: (1 if r["moving"] else 0, r["sog"] or 0.0), reverse=True)
                            raw_total += len(dedup)
                            raw_moving += sum(1 for r in dedup if r["moving"])
                            per_region[cid] = {"total": len(dedup), "moving": sum(1 for r in dedup if r["moving"]), "shown": 0}
                            buckets.append((cid, dedup))

                    if ow_any:
                        sources_used.append("Open Waters AIS")

            # Balanced global selection storing up to 3,600 vessels — prioritizing ALL Indian Ocean corridors
            # while capping Digitraffic Baltic when global corridors are live so India/Indian Ocean shine!
            selected: list[dict[str, Any]] = []
            max_store = 3600
            io_ids = {"singapore", "andaman", "colombo", "kochi", "mumbai", "gujarat", "hormuz", "sunda", "perth", "capetown", "indonesia"}
            if buckets:
                non_baltic = [b for b in buckets if b[0] != "baltic"]
                per_bucket_cap = max(80, max_store // max(1, len(buckets)))
                overflow: list[tuple[str, dict[str, Any]]] = []
                for cid, rows in buckets:
                    # Keep EVERY real vessel in Indian Ocean corridors (up to 650 each), cap Baltic cleanly
                    cap = 650 if cid in io_ids else (min(per_bucket_cap, 90) if (cid == "baltic" and non_baltic) else per_bucket_cap)
                    take = rows[:cap]
                    selected.extend(take)
                    per_region[cid]["shown"] = len(take)
                    for extra in rows[cap:]:
                        overflow.append((cid, extra))
                if len(selected) < max_store and overflow:
                    overflow.sort(key=lambda pair: (1 if pair[1]["moving"] else 0, 1 if pair[0] in io_ids else 0, pair[1]["sog"] or 0.0), reverse=True)
                    for cid, item in overflow[: max_store - len(selected)]:
                        selected.append(item)
                        per_region[cid]["shown"] += 1

            # NEVER overwrite a rich good global snapshot with a degraded Digitraffic-only fallback during OW 429 cooldown
            if ow_hit_429 and self._world_snapshot and len(self._world_snapshot.get("vessels", [])) > len(selected):
                return _filter_payload(
                    self._world_snapshot,
                    moving_only,
                    limit,
                    cached=True,
                    cooldown_s=self._ow_cooldown_remaining(),
                )

            if selected:
                note_parts = [f"Live AIS feeds: {', '.join(sources_used)}."]
                if ow_hit_429:
                    note_parts.append(
                        f"Open Waters AIS is in polite rate-limit cooldown ({self._ow_cooldown_remaining()}s); showing live Digitraffic vessels now and expanding globally automatically after cooldown."
                    )
                else:
                    note_parts.append("Real coastal AIS receivers worldwide — open-ocean gaps remain empty (zero fake ships).")

                payload = {
                    "ok": True,
                    "mode": "world",
                    "data_type": "LIVE",
                    "source": " + ".join(sources_used) if sources_used else "AIS Live",
                    "attribution_url": "https://openwaters.io/ais/",
                    "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                    "total_observed": raw_total,
                    "total_moving_observed": raw_moving,
                    "corridor_errors": errors,
                    "corridors": GLOBAL_CORRIDORS,
                    "per_region": per_region,
                    "vessels": selected,
                    "note": " ".join(note_parts),
                }
                self._world_snapshot = payload
                self._world_snapshot_ts = time.monotonic()
                if "Open Waters AIS" in sources_used:
                    self._save_disk_snapshot(payload)
                return _filter_payload(payload, moving_only, limit, cached=False, cooldown_s=self._ow_cooldown_remaining())

            return {
                "ok": False,
                "mode": "world",
                "data_type": "LIVE",
                "source": "Unavailable (rate-limit cooldown)",
                "attribution_url": "https://openwaters.io/ais/",
                "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "total_observed": 0,
                "total_moving_observed": 0,
                "returned_count": 0,
                "moving_returned": 0,
                "corridor_errors": errors,
                "corridors": GLOBAL_CORRIDORS,
                "per_region": {},
                "vessels": [],
                "cached": False,
                "cooldown_seconds": self._ow_cooldown_remaining(),
                "note": f"Upstream AIS cooldown ({self._ow_cooldown_remaining()}s). Zero fake ships shown.",
            }

    async def get_vessel_track(self, mmsi: int) -> dict[str, Any]:
        if self._ow_cooldown_remaining() > 0:
            return {"ok": False, "mmsi": mmsi, "points": [], "status_code": 429, "cooldown_seconds": self._ow_cooldown_remaining()}
        headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
        url = f"{OPENWATERS_BASE}/v1/vessels/{mmsi}/track"
        async with httpx.AsyncClient(timeout=10.0, headers=headers, follow_redirects=True) as client:
            resp = await client.get(url)
            if resp.status_code == 429:
                self._record_ow_429(resp)
                return {"ok": False, "mmsi": mmsi, "points": [], "status_code": 429, "cooldown_seconds": self._ow_cooldown_remaining()}
            if resp.status_code != 200:
                return {"ok": False, "mmsi": mmsi, "points": [], "status_code": resp.status_code}
            data = resp.json()

        points: list[dict[str, Any]] = []
        if isinstance(data, dict):
            if data.get("type") == "FeatureCollection":
                for f in data.get("features") or []:
                    c = (f.get("geometry") or {}).get("coordinates")
                    p = f.get("properties") or {}
                    if isinstance(c, list) and len(c) >= 2:
                        points.append({"lon": c[0], "lat": c[1], "timestamp": p.get("position_at") or p.get("seen"), "sog": p.get("sog"), "cog": p.get("cog")})
            elif (data.get("geometry") or {}).get("type") == "LineString":
                for c in (data.get("geometry") or {}).get("coordinates") or []:
                    if isinstance(c, list) and len(c) >= 2:
                        points.append({"lon": c[0], "lat": c[1]})
            elif isinstance(data.get("points"), list):
                for pt in data["points"]:
                    if isinstance(pt, dict) and "lat" in pt and "lon" in pt:
                        points.append(pt)
                    elif isinstance(pt, list) and len(pt) >= 2:
                        points.append({"lon": pt[0], "lat": pt[1]})
        return {
            "ok": True,
            "mmsi": mmsi,
            "source": "Open Waters AIS",
            "data_type": "LIVE",
            "point_count": len(points),
            "points": points,
        }

    async def get_stats(self) -> dict[str, Any]:
        if self._stats_cache and (time.monotonic() - self._stats_cache[0]) < 180:
            return self._stats_cache[1]
        if self._ow_cooldown_remaining() > 0:
            return self._stats_cache[1] if self._stats_cache else {"ok": False, "cooldown_seconds": self._ow_cooldown_remaining()}
        headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
        async with httpx.AsyncClient(timeout=8.0, headers=headers, follow_redirects=True) as client:
            resp = await client.get(f"{OPENWATERS_BASE}/v1/stats")
            if resp.status_code == 429:
                self._record_ow_429(resp)
                return self._stats_cache[1] if self._stats_cache else {"ok": False, "cooldown_seconds": self._ow_cooldown_remaining()}
            if resp.status_code != 200:
                return {"ok": False, "status_code": resp.status_code}
            data = resp.json()
        out = {
            "ok": True,
            "source": "Open Waters AIS",
            "events_per_second": round(float((data.get("events") or {}).get("per_second") or 0.0), 1),
            "events_last_24h": (data.get("events") or {}).get("last_24h"),
            "active_streams": (data.get("clients") or {}).get("streams"),
        }
        self._stats_cache = (time.monotonic(), out)
        return out
