"""Global Live AIS Vessel Tracking Service backed by Open Waters AIS (free, no API key).

Honesty policy:
- Every vessel coordinate, MMSI, speed (SOG), course (COG), heading, and timestamp comes
  directly from live Open Waters AIS coastal/cooperative receivers.
- Zero fabricated ships are ever injected into uncovered regions (e.g., mid-ocean or
  coastal stations with no active receiver feed).
"""
from __future__ import annotations

import asyncio
import time
from typing import Any

import httpx

OPENWATERS_BASE = "https://ais.openwaters.io"
USER_AGENT = "WAVEGUARD/1.0 (https://github.com/nareshkumarg2025csecs-crypto/Wavegaurd)"

# Curated major global maritime corridors (minLat, minLon, maxLat, maxLon; each <= 100 sq deg)
GLOBAL_CORRIDORS: list[dict[str, Any]] = [
    {"id": "singapore", "name": "Malacca / Singapore", "bbox": (0.0, 101.0, 4.0, 106.0), "center": (1.26, 103.85)},
    {"id": "colombo", "name": "Colombo / Sri Lanka", "bbox": (4.0, 77.0, 10.0, 83.0), "center": (6.94, 79.84)},
    {"id": "mumbai", "name": "Arabian Sea / Mumbai", "bbox": (15.0, 69.0, 22.0, 74.0), "center": (18.93, 72.86)},
    {"id": "chennai", "name": "Bay of Bengal / Chennai", "bbox": (8.0, 79.0, 16.0, 87.0), "center": (13.08, 80.30)},
    {"id": "hormuz", "name": "Strait of Hormuz", "bbox": (23.0, 53.0, 28.0, 59.0), "center": (26.20, 56.25)},
    {"id": "suez", "name": "Suez / Red Sea", "bbox": (26.0, 31.0, 32.0, 37.0), "center": (29.97, 32.55)},
    {"id": "med", "name": "Mediterranean Sea", "bbox": (35.0, 10.0, 41.0, 18.0), "center": (37.50, 14.20)},
    {"id": "channel", "name": "English Channel / N. Sea", "bbox": (49.0, -2.0, 53.0, 6.0), "center": (51.05, 1.85)},
    {"id": "baltic", "name": "Baltic / Nordic", "bbox": (54.0, 10.0, 60.0, 20.0), "center": (57.00, 15.00)},
    {"id": "tokyo", "name": "Tokyo Bay / Japan", "bbox": (33.0, 138.0, 37.0, 142.0), "center": (35.30, 139.80)},
    {"id": "korea", "name": "Korea Strait / Busan", "bbox": (33.0, 127.0, 37.0, 131.0), "center": (35.05, 129.10)},
    {"id": "sydney", "name": "Sydney / Tasman Sea", "bbox": (-36.0, 149.0, -31.0, 154.0), "center": (-33.86, 151.30)},
    {"id": "us_east", "name": "US East Coast / NY", "bbox": (36.0, -76.0, 42.0, -70.0), "center": (39.50, -73.00)},
    {"id": "us_gulf", "name": "US Gulf Coast", "bbox": (26.0, -96.0, 30.0, -88.0), "center": (28.30, -91.50)},
    {"id": "us_west", "name": "US West Coast / LA", "bbox": (31.0, -122.0, 36.0, -116.0), "center": (33.72, -118.27)},
    {"id": "panama", "name": "Panama Canal", "bbox": (7.0, -82.0, 11.0, -78.0), "center": (9.10, -79.70)},
    {"id": "capetown", "name": "Cape Town / S. Africa", "bbox": (-36.0, 16.0, -31.0, 21.0), "center": (-33.90, 18.42)},
    {"id": "santos", "name": "Santos / Brazil", "bbox": (-26.0, -49.0, -22.0, -42.0), "center": (-23.98, -46.30)},
    {"id": "hawaii", "name": "Hawaii / Central Pacific", "bbox": (18.0, -161.0, 23.0, -154.0), "center": (21.29, -157.86)},
    {"id": "philippines", "name": "Manila / South China Sea", "bbox": (12.0, 118.0, 17.0, 123.0), "center": (14.58, 120.94)},
    {"id": "indonesia", "name": "Java Sea / Jakarta", "bbox": (-8.0, 105.0, -4.0, 113.0), "center": (-6.08, 106.88)},
    {"id": "auckland", "name": "Auckland / S. Pacific", "bbox": (-38.5, 172.0, -34.5, 177.0), "center": (-36.83, 174.77)},
    {"id": "caribbean", "name": "Caribbean / Miami", "bbox": (22.0, -83.0, 27.0, -77.0), "center": (25.77, -80.13)},
    {"id": "gibraltar", "name": "Gibraltar / Atlantic Gate", "bbox": (34.0, -8.5, 38.0, -3.0), "center": (36.12, -5.35)},
    {"id": "canary", "name": "Canary Islands / Atlantic", "bbox": (26.5, -18.5, 29.5, -13.0), "center": (28.13, -15.42)},
    {"id": "alaska", "name": "Vancouver / N. Pacific", "bbox": (47.0, -126.0, 51.0, -122.0), "center": (49.29, -123.12)},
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


def _normalize_feature(feat: dict[str, Any], region_id: str) -> dict[str, Any] | None:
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
    """Ensure bbox obeys Open Waters anonymous <= 100 sq degree cap while staying centered."""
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


class GlobalAISService:
    """Async cached client for Open Waters AIS live global ship telemetry."""

    def __init__(self, cache_ttl_s: float = 30.0) -> None:
        self._cache_ttl_s = cache_ttl_s
        self._cache: dict[str, tuple[float, dict[str, Any]]] = {}

    def _get_cached(self, key: str) -> dict[str, Any] | None:
        hit = self._cache.get(key)
        if not hit:
            return None
        ts, payload = hit
        if (time.monotonic() - ts) > self._cache_ttl_s:
            return None
        return payload

    def _set_cached(self, key: str, payload: dict[str, Any]) -> None:
        self._cache[key] = (time.monotonic(), payload)
        if len(self._cache) > 48:
            oldest = min(self._cache.items(), key=lambda kv: kv[1][0])[0]
            self._cache.pop(oldest, None)

    async def _fetch_bbox(
        self,
        client: httpx.AsyncClient,
        region_id: str,
        bbox: tuple[float, float, float, float],
        max_age: str,
    ) -> list[dict[str, Any]]:
        b_str = f"{bbox[0]},{bbox[1]},{bbox[2]},{bbox[3]}"
        url = f"{OPENWATERS_BASE}/v1/vessels"
        resp = await client.get(
            url,
            params={"bbox": b_str, "max_age": max_age, "kind": "vessel"},
        )
        if resp.status_code != 200:
            return []
        data = resp.json()
        features = data.get("features") or []
        out: list[dict[str, Any]] = []
        for f in features:
            norm = _normalize_feature(f, region_id)
            if norm is not None:
                out.append(norm)
        return out

    async def get_live_vessels(
        self,
        mode: str = "world",
        bbox: str | None = None,
        max_age: str = "2h",
        moving_only: bool = False,
        limit: int = 900,
    ) -> dict[str, Any]:
        limit = max(50, min(2000, limit))
        cache_key = f"{mode}|{bbox or ''}|{max_age}|{int(moving_only)}|{limit}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            return {**cached, "cached": True}

        headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
        per_region: dict[str, dict[str, int]] = {}
        seen: set[int] = set()
        selected: list[dict[str, Any]] = []
        raw_total = 0
        raw_moving = 0
        errors = 0

        async with httpx.AsyncClient(timeout=9.0, headers=headers, follow_redirects=True) as client:
            if bbox:
                parts = [float(x.strip()) for x in bbox.split(",")]
                if len(parts) != 4:
                    raise ValueError("bbox must be minLat,minLon,maxLat,maxLon")
                clamped = _clamp_bbox_to_100sqdeg(parts[0], parts[1], parts[2], parts[3])
                try:
                    rows = await self._fetch_bbox(client, "viewport", clamped, max_age)
                except Exception:
                    rows = []
                    errors += 1
                raw_total = len(rows)
                raw_moving = sum(1 for r in rows if r["moving"])
                filtered = [r for r in rows if (r["moving"] if moving_only else True)]
                # Prioritize moving vessels, then highest speed
                filtered.sort(key=lambda r: (1 if r["moving"] else 0, r["sog"] or 0.0), reverse=True)
                selected = filtered[:limit]
                per_region["viewport"] = {"total": raw_total, "moving": raw_moving, "shown": len(selected)}
            else:
                tasks = [
                    self._fetch_bbox(client, c["id"], c["bbox"], max_age)
                    for c in GLOBAL_CORRIDORS
                ]
                results = await asyncio.gather(*tasks, return_exceptions=True)

                buckets: list[tuple[str, list[dict[str, Any]]]] = []
                for c, res in zip(GLOBAL_CORRIDORS, results):
                    cid = c["id"]
                    if isinstance(res, Exception):
                        errors += 1
                        per_region[cid] = {"total": 0, "moving": 0, "shown": 0}
                        continue
                    deduped = []
                    for r in res:
                        if r["mmsi"] in seen:
                            continue
                        seen.add(r["mmsi"])
                        deduped.append(r)
                    r_total = len(deduped)
                    r_moving = sum(1 for r in deduped if r["moving"])
                    raw_total += r_total
                    raw_moving += r_moving
                    filtered = [r for r in deduped if (r["moving"] if moving_only else True)]
                    # Moving ships first so the globe highlights live motion worldwide
                    filtered.sort(key=lambda r: (1 if r["moving"] else 0, r["sog"] or 0.0), reverse=True)
                    per_region[cid] = {"total": r_total, "moving": r_moving, "shown": 0}
                    if filtered:
                        buckets.append((cid, filtered))

                # Balanced round-robin quota so dense corridors (e.g. English Channel)
                # don't crowd out Mumbai, Colombo, Singapore, Tokyo, US, Suez, Cape Town, etc.
                per_bucket_cap = max(18, limit // max(1, len(buckets)))
                overflow: list[tuple[str, dict[str, Any]]] = []
                for cid, rows in buckets:
                    take = rows[:per_bucket_cap]
                    selected.extend(take)
                    per_region[cid]["shown"] = len(take)
                    if len(rows) > per_bucket_cap:
                        for extra in rows[per_bucket_cap:]:
                            overflow.append((cid, extra))

                if len(selected) < limit and overflow:
                    # Prefer remaining moving ships worldwide
                    overflow.sort(key=lambda pair: (1 if pair[1]["moving"] else 0, pair[1]["sog"] or 0.0), reverse=True)
                    remaining = limit - len(selected)
                    for cid, item in overflow[:remaining]:
                        selected.append(item)
                        per_region[cid]["shown"] += 1

        payload: dict[str, Any] = {
            "ok": errors < (1 if bbox else len(GLOBAL_CORRIDORS)),
            "mode": "viewport" if bbox else "world",
            "data_type": "LIVE",
            "source": "Open Waters AIS (ais.openwaters.io)",
            "attribution_url": "https://openwaters.io/ais/",
            "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "total_observed": raw_total,
            "total_moving_observed": raw_moving,
            "returned_count": len(selected),
            "moving_returned": sum(1 for v in selected if v["moving"]),
            "corridor_errors": errors,
            "corridors": GLOBAL_CORRIDORS,
            "per_region": per_region,
            "vessels": selected,
            "cached": False,
            "note": (
                "Real live AIS vessel telemetry from Open Waters volunteer & cooperative coastal receivers. "
                "Regions without an active coastal AIS station (e.g., open ocean or parts of Bay of Bengal) "
                "honestly show zero vessels — never fabricated."
            ),
        }
        self._set_cached(cache_key, payload)
        return payload

    async def get_vessel_track(self, mmsi: int) -> dict[str, Any]:
        headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
        url = f"{OPENWATERS_BASE}/v1/vessels/{mmsi}/track"
        async with httpx.AsyncClient(timeout=10.0, headers=headers, follow_redirects=True) as client:
            resp = await client.get(url)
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
        cached = self._get_cached("__stats__")
        if cached is not None:
            return cached
        headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
        async with httpx.AsyncClient(timeout=8.0, headers=headers, follow_redirects=True) as client:
            resp = await client.get(f"{OPENWATERS_BASE}/v1/stats")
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
        self._set_cached("__stats__", out)
        return out
