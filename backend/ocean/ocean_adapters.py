"""Scientific ocean data adapters for WAVEGUARD.

Every adapter connects strictly to verified official endpoints OR reports
honest CREDENTIALS_REQUIRED / UNAVAILABLE statuses. Never fabricates values.
"""
from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import httpx

from .ocean_cache import OceanCache
from .ocean_data_processor import (
    compute_grid_stats,
    kelvin_to_celsius,
    kmh_to_ms,
    speed_dir_to_uv,
    validate_bbox,
)
from .ocean_metadata import DATASET_REGISTRY


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _env_present(keys: List[str]) -> bool:
    return all(bool(os.getenv(k, "").strip()) for k in keys)


class GebcoAdapter:
    """GEBCO_2026 global bathymetry via official live WMS (no credentials required)."""

    meta = DATASET_REGISTRY["gebco_2026"]

    def get_wms_info(self) -> Dict[str, Any]:
        return {
            "ok": True,
            "status": "LIVE",
            "data_type": "MODEL_ANALYSIS",
            "dataset": self.meta,
            "legend": [
                {"depth_m": 0, "label": "Sea Level (0 m)", "color": "#7DD3FC"},
                {"depth_m": -200, "label": "Continental Shelf (-200 m)", "color": "#0EA5E9"},
                {"depth_m": -1000, "label": "Continental Slope (-1,000 m)", "color": "#0369A1"},
                {"depth_m": -3000, "label": "Abyssal Plain (-3,000 m)", "color": "#1E3A8A"},
                {"depth_m": -5000, "label": "Deep Trench (-5,000+ m)", "color": "#091534"},
            ],
            "local_mesh_available": False,
            "note": (
                "Live GEBCO_2026 WMS tiles (GEBCO_LATEST, GEBCO_LATEST_2, GEBCO_LATEST_TID) stream directly "
                "into CesiumJS. For local 3D underwater GeoTIFF/NetCDF mesh extraction, download a regional "
                "crop from https://download.gebco.net/ and run backend/ocean/ingest_gebco.py."
            ),
        }


class OpenMeteoMarineAdapter:
    """Live NO-AUTH global marine wave & surface current forecast (ECMWF/Météo-France/DWD)."""

    meta = DATASET_REGISTRY["open_meteo_marine"]
    BASE_URL = "https://marine-api.open-meteo.com/v1/marine"

    def __init__(self, cache: OceanCache) -> None:
        self.cache = cache

    async def get_point_forecast(self, lat: float, lon: float, forecast_days: int = 3) -> Dict[str, Any]:
        days = max(1, min(7, forecast_days))
        key = f"openmeteo:pt:{lat:.2f}:{lon:.2f}:{days}"
        cached = self.cache.get(key, ttl_sec=1800)
        if cached:
            return cached

        params = {
            "latitude": round(lat, 4),
            "longitude": round(lon, 4),
            "hourly": ",".join([
                "wave_height",
                "wave_direction",
                "wave_period",
                "wind_wave_height",
                "swell_wave_height",
                "swell_wave_period",
                "swell_wave_direction",
                "ocean_current_velocity",
                "ocean_current_direction",
            ]),
            "forecast_days": days,
            "timezone": "GMT",
        }
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.get(self.BASE_URL, params=params)
                resp.raise_for_status()
                raw = resp.json()
        except Exception as exc:
            stale = self.cache.get(key, allow_stale=True)
            if stale:
                stale["warning"] = f"Live fetch failed ({exc}); serving last valid cached forecast."
                return stale
            return {
                "ok": False,
                "status": "UNAVAILABLE",
                "data_type": "FORECAST",
                "dataset": self.meta,
                "error": str(exc),
                "series": [],
            }

        hourly = raw.get("hourly", {})
        times = hourly.get("time", [])
        series: List[Dict[str, Any]] = []
        for idx, ts in enumerate(times):
            spd_kmh = (hourly.get("ocean_current_velocity") or [None] * len(times))[idx]
            spd_ms = kmh_to_ms(spd_kmh)
            cdir = (hourly.get("ocean_current_direction") or [None] * len(times))[idx]
            u_ms, v_ms = speed_dir_to_uv(spd_ms, cdir)
            series.append({
                "timestamp": f"{ts}:00Z" if len(ts) == 16 else ts,
                "significant_wave_height_m": (hourly.get("wave_height") or [None] * len(times))[idx],
                "wave_direction_deg": (hourly.get("wave_direction") or [None] * len(times))[idx],
                "wave_period_s": (hourly.get("wave_period") or [None] * len(times))[idx],
                "wind_wave_height_m": (hourly.get("wind_wave_height") or [None] * len(times))[idx],
                "swell_wave_height_m": (hourly.get("swell_wave_height") or [None] * len(times))[idx],
                "swell_wave_period_s": (hourly.get("swell_wave_period") or [None] * len(times))[idx],
                "swell_wave_direction_deg": (hourly.get("swell_wave_direction") or [None] * len(times))[idx],
                "current_speed_ms": spd_ms,
                "current_direction_deg": cdir,
                "current_u_ms": u_ms,
                "current_v_ms": v_ms,
            })

        # Select latest timestamp <= current UTC hour (or first entry)
        now_iso = _utc_now_iso()[:13]
        current_item = next((s for s in series if s["timestamp"][:13] == now_iso), series[0] if series else None)

        payload: Dict[str, Any] = {
            "ok": True,
            "status": "LIVE",
            "data_type": "FORECAST",
            "cached": False,
            "fetched_at": _utc_now_iso(),
            "dataset": self.meta,
            "query": {"lat": lat, "lon": lon, "forecast_days": days},
            "units": {
                "significant_wave_height_m": "m",
                "wave_direction_deg": "deg",
                "wave_period_s": "s",
                "current_speed_ms": "m/s",
                "current_u_ms": "m/s (eastward)",
                "current_v_ms": "m/s (northward)",
            },
            "current": current_item,
            "available_timestamps": [s["timestamp"] for s in series],
            "series": series,
        }
        self.cache.set(key, payload, payload["fetched_at"])
        return payload

    async def get_current_vector_grid(
        self,
        lat_min: float,
        lat_max: float,
        lon_min: float,
        lon_max: float,
        grid_n: int = 4,
    ) -> Dict[str, Any]:
        """Fetch a small regional matrix of real current vectors (u, v) for Cesium particle flow."""
        lat_min, lat_max, lon_min, lon_max = validate_bbox(lat_min, lat_max, lon_min, lon_max)
        n = max(2, min(5, grid_n))
        key = f"openmeteo:grid:{lat_min:.1f}:{lat_max:.1f}:{lon_min:.1f}:{lon_max:.1f}:{n}"
        cached = self.cache.get(key, ttl_sec=3600)
        if cached:
            return cached

        lats: List[float] = []
        lons: List[float] = []
        for i in range(n):
            la = lat_min + (lat_max - lat_min) * (i / (n - 1))
            for j in range(n):
                lo = lon_min + (lon_max - lon_min) * (j / (n - 1))
                lats.append(round(la, 3))
                lons.append(round(lo, 3))

        params = {
            "latitude": ",".join(str(x) for x in lats),
            "longitude": ",".join(str(x) for x in lons),
            "current": "wave_height,wave_direction,wave_period,ocean_current_velocity,ocean_current_direction",
            "timezone": "GMT",
        }
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(self.BASE_URL, params=params)
                resp.raise_for_status()
                raw_list = resp.json()
        except Exception as exc:
            stale = self.cache.get(key, allow_stale=True)
            if stale:
                stale["warning"] = f"Live vector grid failed ({exc}); serving cached vectors."
                return stale
            return {
                "ok": False,
                "status": "UNAVAILABLE",
                "data_type": "FORECAST",
                "dataset": self.meta,
                "error": str(exc),
                "vectors": [],
            }

        if isinstance(raw_list, dict):
            raw_list = [raw_list]

        vectors: List[Dict[str, Any]] = []
        timestamp: Optional[str] = None
        for idx, item in enumerate(raw_list):
            cur = item.get("current", {})
            if cur.get("time") and not timestamp:
                t = cur["time"]
                timestamp = f"{t}:00Z" if len(t) == 16 else t
            spd_ms = kmh_to_ms(cur.get("ocean_current_velocity"))
            cdir = cur.get("ocean_current_direction")
            u_ms, v_ms = speed_dir_to_uv(spd_ms, cdir)
            hs = cur.get("wave_height")
            # Exclude inland cells with null wave height and null current velocity
            if hs is None and spd_ms is None:
                continue
            vectors.append({
                "lat": lats[idx],
                "lon": lons[idx],
                "wave_height_m": hs,
                "wave_direction_deg": cur.get("wave_direction"),
                "wave_period_s": cur.get("wave_period"),
                "current_speed_ms": spd_ms,
                "current_direction_deg": cdir,
                "u_ms": u_ms,
                "v_ms": v_ms,
            })

        payload: Dict[str, Any] = {
            "ok": True,
            "status": "LIVE",
            "data_type": "FORECAST",
            "depth_m": 0,
            "cached": False,
            "fetched_at": _utc_now_iso(),
            "timestamp": timestamp,
            "dataset": self.meta,
            "bbox": {"lat_min": lat_min, "lat_max": lat_max, "lon_min": lon_min, "lon_max": lon_max},
            "vectors": vectors,
        }
        self.cache.set(key, payload, payload["fetched_at"])
        return payload


class OpenMeteoWindAdapter:
    """Live NO-AUTH 10m surface wind speed, direction, and gusts via Open-Meteo Weather API."""

    meta = DATASET_REGISTRY["open_meteo_wind"]
    BASE_URL = "https://api.open-meteo.com/v1/forecast"

    def __init__(self, cache: OceanCache) -> None:
        self.cache = cache

    async def get_point_wind(self, lat: float, lon: float, forecast_days: int = 3) -> Dict[str, Any]:
        days = max(1, min(7, forecast_days))
        key = f"openmeteo:wind:pt:{lat:.2f}:{lon:.2f}:{days}"
        cached = self.cache.get(key, ttl_sec=900)
        if cached:
            return cached

        params = {
            "latitude": round(lat, 4),
            "longitude": round(lon, 4),
            "current": "wind_speed_10m,wind_direction_10m,wind_gusts_10m",
            "hourly": "wind_speed_10m,wind_direction_10m,wind_gusts_10m",
            "wind_speed_unit": "ms",
            "forecast_days": days,
            "timezone": "GMT",
        }
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.get(self.BASE_URL, params=params)
                resp.raise_for_status()
                raw = resp.json()
        except Exception as exc:
            stale = self.cache.get(key, allow_stale=True)
            if stale:
                stale["warning"] = f"Live wind fetch failed ({exc}); serving cached wind data."
                return stale
            return {"ok": False, "status": "UNAVAILABLE", "data_type": "FORECAST", "dataset": self.meta, "error": str(exc), "series": []}

        cur = raw.get("current", {})
        c_spd = cur.get("wind_speed_10m")
        c_dir_from = cur.get("wind_direction_10m")
        # Convert meteorological "from" direction to vector "toward" direction for arrows
        c_dir_toward = (c_dir_from + 180.0) % 360.0 if c_dir_from is not None else None
        cu, cv = speed_dir_to_uv(c_spd, c_dir_toward)
        current_item = {
            "timestamp": f"{cur['time']}:00Z" if cur.get("time") and len(cur["time"]) == 16 else cur.get("time"),
            "wind_speed_ms": c_spd,
            "wind_speed_kt": round(c_spd * 1.94384, 2) if c_spd is not None else None,
            "wind_direction_deg": c_dir_from,
            "wind_gusts_ms": cur.get("wind_gusts_10m"),
            "u_ms": cu,
            "v_ms": cv,
        }

        hourly = raw.get("hourly", {})
        times = hourly.get("time", [])
        series: List[Dict[str, Any]] = []
        for idx, ts in enumerate(times):
            spd = (hourly.get("wind_speed_10m") or [None] * len(times))[idx]
            wdir = (hourly.get("wind_direction_10m") or [None] * len(times))[idx]
            gust = (hourly.get("wind_gusts_10m") or [None] * len(times))[idx]
            series.append({
                "timestamp": f"{ts}:00Z" if len(ts) == 16 else ts,
                "wind_speed_ms": spd,
                "wind_speed_kt": round(spd * 1.94384, 2) if spd is not None else None,
                "wind_direction_deg": wdir,
                "wind_gusts_ms": gust,
            })

        payload: Dict[str, Any] = {
            "ok": True,
            "status": "LIVE",
            "data_type": "FORECAST",
            "cached": False,
            "fetched_at": _utc_now_iso(),
            "dataset": self.meta,
            "query": {"lat": lat, "lon": lon, "forecast_days": days},
            "units": {"wind_speed_ms": "m/s", "wind_speed_kt": "knots", "wind_direction_deg": "deg (from)", "wind_gusts_ms": "m/s"},
            "current": current_item,
            "series": series,
        }
        self.cache.set(key, payload, payload["fetched_at"])
        return payload

    async def get_wind_vector_grid(
        self,
        lat_min: float,
        lat_max: float,
        lon_min: float,
        lon_max: float,
        grid_n: int = 4,
    ) -> Dict[str, Any]:
        lat_min, lat_max, lon_min, lon_max = validate_bbox(lat_min, lat_max, lon_min, lon_max)
        n = max(2, min(5, grid_n))
        key = f"openmeteo:wind:grid:{lat_min:.1f}:{lat_max:.1f}:{lon_min:.1f}:{lon_max:.1f}:{n}"
        cached = self.cache.get(key, ttl_sec=1200)
        if cached:
            return cached

        lats: List[float] = []
        lons: List[float] = []
        for i in range(n):
            la = lat_min + (lat_max - lat_min) * (i / (n - 1))
            for j in range(n):
                lo = lon_min + (lon_max - lon_min) * (j / (n - 1))
                lats.append(round(la, 3))
                lons.append(round(lo, 3))

        params = {
            "latitude": ",".join(str(x) for x in lats),
            "longitude": ",".join(str(x) for x in lons),
            "current": "wind_speed_10m,wind_direction_10m,wind_gusts_10m",
            "wind_speed_unit": "ms",
            "timezone": "GMT",
        }
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(self.BASE_URL, params=params)
                resp.raise_for_status()
                raw_list = resp.json()
        except Exception as exc:
            stale = self.cache.get(key, allow_stale=True)
            if stale:
                stale["warning"] = f"Live wind grid failed ({exc}); serving cached vectors."
                return stale
            return {"ok": False, "status": "UNAVAILABLE", "data_type": "FORECAST", "dataset": self.meta, "error": str(exc), "vectors": []}

        if isinstance(raw_list, dict):
            raw_list = [raw_list]

        vectors: List[Dict[str, Any]] = []
        timestamp: Optional[str] = None
        for idx, item in enumerate(raw_list):
            cur = item.get("current", {})
            if cur.get("time") and not timestamp:
                t = cur["time"]
                timestamp = f"{t}:00Z" if len(t) == 16 else t
            spd = cur.get("wind_speed_10m")
            wdir_from = cur.get("wind_direction_10m")
            wdir_toward = (wdir_from + 180.0) % 360.0 if wdir_from is not None else None
            u_ms, v_ms = speed_dir_to_uv(spd, wdir_toward)
            vectors.append({
                "lat": lats[idx],
                "lon": lons[idx],
                "wind_speed_ms": spd,
                "wind_speed_kt": round(spd * 1.94384, 1) if spd is not None else None,
                "wind_direction_deg": wdir_from,
                "wind_gusts_ms": cur.get("wind_gusts_10m"),
                "u_ms": u_ms,
                "v_ms": v_ms,
            })

        payload: Dict[str, Any] = {
            "ok": True,
            "status": "LIVE",
            "data_type": "FORECAST",
            "cached": False,
            "fetched_at": _utc_now_iso(),
            "timestamp": timestamp,
            "dataset": self.meta,
            "bbox": {"lat_min": lat_min, "lat_max": lat_max, "lon_min": lon_min, "lon_max": lon_max},
            "vectors": vectors,
        }
        self.cache.set(key, payload, payload["fetched_at"])
        return payload


class NoaaErddapAdapter:
    """Live NO-AUTH NOAA CoastWatch ERDDAP adapters (SST, VIIRS Chlorophyll-a, SMAP Salinity)."""

    def __init__(self, cache: OceanCache) -> None:
        self.cache = cache

    async def get_sst(
        self,
        lat_min: float,
        lat_max: float,
        lon_min: float,
        lon_max: float,
        stride: int = 8,
    ) -> Dict[str, Any]:
        meta = DATASET_REGISTRY["noaa_sst_blended"]
        lat_min, lat_max, lon_min, lon_max = validate_bbox(lat_min, lat_max, lon_min, lon_max)
        s = max(2, min(20, stride))
        key = f"noaa:sst:{lat_min:.1f}:{lat_max:.1f}:{lon_min:.1f}:{lon_max:.1f}:{s}"
        cached = self.cache.get(key, ttl_sec=10800)
        if cached:
            return cached

        url = (
            "https://coastwatch.noaa.gov/erddap/griddap/noaacwBLENDEDsstDaily.json"
            f"?analysed_sst[(last)][({lat_min}):{s}:({lat_max})][({lon_min}):{s}:({lon_max})]"
        )
        try:
            async with httpx.AsyncClient(timeout=18.0) as client:
                resp = await client.get(url)
                resp.raise_for_status()
                table = resp.json()["table"]
        except Exception as exc:
            stale = self.cache.get(key, allow_stale=True)
            if stale:
                stale["warning"] = f"NOAA SST fetch failed ({exc}); serving cached grid."
                return stale
            return {"ok": False, "status": "UNAVAILABLE", "data_type": "OBSERVED", "dataset": meta, "error": str(exc), "points": []}

        points: List[Dict[str, Any]] = []
        timestamp: Optional[str] = None
        for row in table.get("rows", []):
            ts, la, lo, k_val = row[0], row[1], row[2], row[3]
            if not timestamp:
                timestamp = ts
            c_val = kelvin_to_celsius(float(k_val)) if k_val is not None else None
            points.append({"lat": round(float(la), 4), "lon": round(float(lo), 4), "value": c_val})

        payload = {
            "ok": True,
            "status": "LIVE",
            "data_type": "OBSERVED",
            "cached": False,
            "fetched_at": _utc_now_iso(),
            "timestamp": timestamp,
            "variable": "analysed_sst",
            "unit": "°C",
            "dataset": meta,
            "bbox": {"lat_min": lat_min, "lat_max": lat_max, "lon_min": lon_min, "lon_max": lon_max},
            "stats": compute_grid_stats(points, "value"),
            "legend": [
                {"value": 24, "label": "24°C", "color": "#1D4ED8"},
                {"value": 26, "label": "26°C", "color": "#06B6D4"},
                {"value": 28, "label": "28°C", "color": "#2DD4BF"},
                {"value": 30, "label": "30°C", "color": "#F59E0B"},
                {"value": 32, "label": "32°C", "color": "#EF4444"},
            ],
            "points": points,
        }
        self.cache.set(key, payload, payload["fetched_at"])
        return payload

    async def get_chlorophyll(
        self,
        lat_min: float,
        lat_max: float,
        lon_min: float,
        lon_max: float,
        stride: int = 12,
    ) -> Dict[str, Any]:
        meta = DATASET_REGISTRY["noaa_chlorophyll_viirs"]
        lat_min, lat_max, lon_min, lon_max = validate_bbox(lat_min, lat_max, lon_min, lon_max)
        s = max(4, min(30, stride))
        key = f"noaa:chl:{lat_min:.1f}:{lat_max:.1f}:{lon_min:.1f}:{lon_max:.1f}:{s}"
        cached = self.cache.get(key, ttl_sec=21600)
        if cached:
            return cached

        # Note: VIIRS latitude axis is descending (lat_max -> lat_min)
        url = (
            "https://coastwatch.noaa.gov/erddap/griddap/noaacwNPPVIIRSchlaDaily.json"
            f"?chlor_a[(last)][(0.0)][({lat_max}):{s}:({lat_min})][({lon_min}):{s}:({lon_max})]"
        )
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.get(url)
                resp.raise_for_status()
                table = resp.json()["table"]
        except Exception as exc:
            stale = self.cache.get(key, allow_stale=True)
            if stale:
                stale["warning"] = f"NOAA VIIRS Chl-a fetch failed ({exc}); serving cached grid."
                return stale
            return {"ok": False, "status": "UNAVAILABLE", "data_type": "OBSERVED", "dataset": meta, "error": str(exc), "points": []}

        points: List[Dict[str, Any]] = []
        timestamp: Optional[str] = None
        for row in table.get("rows", []):
            ts, _alt, la, lo, val = row[0], row[1], row[2], row[3], row[4]
            if not timestamp:
                timestamp = ts
            points.append({
                "lat": round(float(la), 4),
                "lon": round(float(lo), 4),
                "value": round(float(val), 4) if val is not None else None,
            })

        payload = {
            "ok": True,
            "status": "LIVE",
            "data_type": "OBSERVED",
            "cached": False,
            "fetched_at": _utc_now_iso(),
            "timestamp": timestamp,
            "variable": "chlor_a",
            "unit": "mg/m³",
            "dataset": meta,
            "bbox": {"lat_min": lat_min, "lat_max": lat_max, "lon_min": lon_min, "lon_max": lon_max},
            "stats": compute_grid_stats(points, "value"),
            "legend": [
                {"value": 0.05, "label": "0.05", "color": "#1E3A8A"},
                {"value": 0.2, "label": "0.2", "color": "#0EA5E9"},
                {"value": 0.5, "label": "0.5", "color": "#14B8A6"},
                {"value": 1.5, "label": "1.5", "color": "#84CC16"},
                {"value": 5.0, "label": "5.0+", "color": "#FACC15"},
            ],
            "points": points,
        }
        self.cache.set(key, payload, payload["fetched_at"])
        return payload

    async def get_salinity(
        self,
        lat_min: float,
        lat_max: float,
        lon_min: float,
        lon_max: float,
        stride: int = 2,
    ) -> Dict[str, Any]:
        meta = DATASET_REGISTRY["noaa_salinity_smap"]
        lat_min, lat_max, lon_min, lon_max = validate_bbox(lat_min, lat_max, lon_min, lon_max)
        s = max(1, min(6, stride))
        key = f"noaa:sss:{lat_min:.1f}:{lat_max:.1f}:{lon_min:.1f}:{lon_max:.1f}:{s}"
        cached = self.cache.get(key, ttl_sec=21600)
        if cached:
            return cached

        url = (
            "https://coastwatch.noaa.gov/erddap/griddap/noaacwSMAPsssDaily.json"
            f"?sss[(last)][(0.0)][({lat_min}):{s}:({lat_max})][({lon_min}):{s}:({lon_max})]"
        )
        try:
            async with httpx.AsyncClient(timeout=18.0) as client:
                resp = await client.get(url)
                resp.raise_for_status()
                table = resp.json()["table"]
        except Exception as exc:
            stale = self.cache.get(key, allow_stale=True)
            if stale:
                stale["warning"] = f"NOAA SMAP SSS fetch failed ({exc}); serving cached grid."
                return stale
            return {"ok": False, "status": "UNAVAILABLE", "data_type": "OBSERVED", "dataset": meta, "error": str(exc), "points": []}

        points: List[Dict[str, Any]] = []
        timestamp: Optional[str] = None
        for row in table.get("rows", []):
            ts, _alt, la, lo, val = row[0], row[1], row[2], row[3], row[4]
            if not timestamp:
                timestamp = ts
            points.append({
                "lat": round(float(la), 4),
                "lon": round(float(lo), 4),
                "value": round(float(val), 3) if val is not None else None,
            })

        payload = {
            "ok": True,
            "status": "LIVE",
            "data_type": "OBSERVED",
            "cached": False,
            "fetched_at": _utc_now_iso(),
            "timestamp": timestamp,
            "variable": "sss",
            "unit": "PSU",
            "dataset": meta,
            "bbox": {"lat_min": lat_min, "lat_max": lat_max, "lon_min": lon_min, "lon_max": lon_max},
            "stats": compute_grid_stats(points, "value"),
            "legend": [
                {"value": 28, "label": "28 PSU", "color": "#0EA5E9"},
                {"value": 31, "label": "31 PSU", "color": "#2DD4BF"},
                {"value": 33, "label": "33 PSU", "color": "#A78BFA"},
                {"value": 35, "label": "35 PSU", "color": "#F59E0B"},
            ],
            "points": points,
        }
        self.cache.set(key, payload, payload["fetched_at"])
        return payload


class CredentialedSourceAdapter:
    """Honest status wrapper for datasets requiring external credentials (Copernicus, NASA OB.DAAC, GEE/HYCOM)."""

    @staticmethod
    def status_response(dataset_key: str, extra_note: str = "") -> Dict[str, Any]:
        meta = DATASET_REGISTRY[dataset_key]
        req_env = meta.get("required_env", [])
        configured = _env_present(req_env)
        return {
            "ok": False,
            "status": "CONFIGURED_TOOLBOX_REQUIRED" if configured else "CREDENTIALS_REQUIRED",
            "data_type": meta["data_type"],
            "credentials_configured": configured,
            "required_env": req_env,
            "dataset": meta,
            "message": (
                extra_note
                or f"Set {', '.join(req_env)} in backend/.env to enable direct subset extraction from {meta['provider']}."
            ),
            "points": [],
        }
