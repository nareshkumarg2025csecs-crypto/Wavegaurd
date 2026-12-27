"""Scientific unit normalization, vector math, and grid validation helpers."""
from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Tuple


def kelvin_to_celsius(k: Optional[float]) -> Optional[float]:
    if k is None or not math.isfinite(k):
        return None
    return round(k - 273.15, 3)


def kmh_to_ms(kmh: Optional[float]) -> Optional[float]:
    if kmh is None or not math.isfinite(kmh):
        return None
    return round(kmh / 3.6, 3)


def speed_dir_to_uv(speed_ms: Optional[float], dir_deg: Optional[float]) -> Tuple[Optional[float], Optional[float]]:
    """Convert oceanographic current speed (m/s) and direction-toward (deg clockwise from North)
    into eastward (u) and northward (v) velocity components in m/s.
    """
    if speed_ms is None or dir_deg is None:
        return None, None
    if not (math.isfinite(speed_ms) and math.isfinite(dir_deg)):
        return None, None
    rad = math.radians(dir_deg)
    u = speed_ms * math.sin(rad)
    v = speed_ms * math.cos(rad)
    return round(u, 4), round(v, 4)


def uv_to_speed_dir(u_ms: float, v_ms: float) -> Tuple[float, float]:
    speed = math.hypot(u_ms, v_ms)
    direction = (math.degrees(math.atan2(u_ms, v_ms)) + 360.0) % 360.0
    return round(speed, 4), round(direction, 1)


def validate_bbox(
    lat_min: float,
    lat_max: float,
    lon_min: float,
    lon_max: float,
) -> Tuple[float, float, float, float]:
    if not (-90.0 <= lat_min < lat_max <= 90.0):
        raise ValueError("Latitude bounds must satisfy -90 <= lat_min < lat_max <= 90.")
    if not (-180.0 <= lon_min < lon_max <= 180.0):
        raise ValueError("Longitude bounds must satisfy -180 <= lon_min < lon_max <= 180.")
    # Guard against accidental global downloads
    if (lat_max - lat_min) > 25.0 or (lon_max - lon_min) > 25.0:
        raise ValueError("Regional subset cannot exceed 25° × 25° per request.")
    return lat_min, lat_max, lon_min, lon_max


def compute_grid_stats(points: List[Dict[str, Any]], value_key: str) -> Dict[str, Any]:
    vals = [float(p[value_key]) for p in points if p.get(value_key) is not None and math.isfinite(float(p[value_key]))]
    total = len(points)
    valid = len(vals)
    if not vals:
        return {"total_cells": total, "valid_cells": 0, "missing_cells": total, "min": None, "max": None, "mean": None}
    return {
        "total_cells": total,
        "valid_cells": valid,
        "missing_cells": total - valid,
        "min": round(min(vals), 3),
        "max": round(max(vals), 3),
        "mean": round(sum(vals) / valid, 3),
    }
