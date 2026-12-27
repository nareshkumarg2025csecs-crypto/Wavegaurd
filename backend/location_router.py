"""FastAPI router for authenticated ESP32 Wi-Fi scan uploads & dashboard reads."""
from __future__ import annotations

import hmac
import os
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from pydantic import BaseModel, Field

from .location_models import LocationDatabase
from .wifi_geolocation_service import WifiGeolocationService, detect_implausible_jump
from .wifi_scanner_data import DEVICE_ID_REGEX, WifiScanRequest, filter_and_sort_access_points


class ManualLocationRequest(BaseModel):
    device_id: str = Field(..., min_length=3, max_length=64)
    label: Optional[str] = Field(default=None, max_length=140)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    accuracy_m: float = Field(default=15.0, ge=1.0, le=50000.0)
    note: Optional[str] = Field(default="USB-connected reference coordinate", max_length=280)

router = APIRouter(prefix="/api/v1", tags=["Wi-Fi Positioning"])


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int = 30, window_sec: float = 60.0) -> None:
        self.max_requests = max_requests
        self.window_sec = window_sec
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    def check(self, key: str) -> bool:
        now = time.monotonic()
        dq = self._hits[key]
        while dq and now - dq[0] > self.window_sec:
            dq.popleft()
        if len(dq) >= self.max_requests:
            return False
        dq.append(now)
        return True


def get_db(request: Request) -> LocationDatabase:
    return request.app.state.location_db


def get_geo_service(request: Request) -> WifiGeolocationService:
    return request.app.state.geo_service


def get_rate_limiter(request: Request) -> SlidingWindowRateLimiter:
    return request.app.state.rate_limiter


def verify_device_key(x_device_key: Optional[str] = Header(default=None)) -> str:
    expected = os.getenv("DEVICE_API_KEY", "").strip()
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="DEVICE_API_KEY is not configured on backend server.",
        )
    if not x_device_key or not hmac.compare_digest(x_device_key, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing device API key.",
        )
    return x_device_key


@router.get("/health")
async def health_check(db=Depends(get_db)) -> dict:
    db_engine = getattr(db, "engine", "sqlite")
    db_ok = db.ping() if hasattr(db, "ping") else True
    return {
        "ok": True,
        "service": "waveguard-mysql-api",
        "db_engine": db_engine,
        "db_connected": db_ok,
        "geolocation_key_configured": bool(os.getenv("GOOGLE_GEOLOCATION_API_KEY", "").strip()),
        "mock_mode": os.getenv("MOCK_GEOLOCATION_MODE", "false").lower() == "true",
    }


@router.post("/device/location/wifi-scan")
async def submit_wifi_scan(
    payload: WifiScanRequest,
    _auth: str = Depends(verify_device_key),
    db: LocationDatabase = Depends(get_db),
    geo: WifiGeolocationService = Depends(get_geo_service),
    limiter: SlidingWindowRateLimiter = Depends(get_rate_limiter),
) -> dict:
    if not limiter.check(f"scan:{payload.device_id}"):
        raise HTTPException(status_code=429, detail="Rate limit exceeded for device Wi-Fi scans.")

    filtered = filter_and_sort_access_points(payload.access_points, max_aps=12)
    outcome = await geo.locate(filtered.usable_aps)

    jump_flagged = False
    if outcome.ok and outcome.latitude is not None and outcome.longitude is not None:
        prev = db.get_latest_valid_location(payload.device_id)
        if prev and prev["source"] == "WIFI_GEOLOCATION":
            jump_flagged = detect_implausible_jump(
                prev["latitude"], prev["longitude"], outcome.latitude, outcome.longitude
            )

    record = db.insert_location(
        device_id=payload.device_id,
        latitude=outcome.latitude,
        longitude=outcome.longitude,
        accuracy_m=outcome.accuracy_m,
        source=outcome.source,
        ap_count=len(filtered.usable_aps),
        confidence=outcome.confidence,
        status=outcome.status,
        diagnostic_message=outcome.diagnostic_message,
        jump_flagged=jump_flagged,
        timestamp=payload.timestamp,
    )

    return {
        "ok": outcome.ok,
        "status": outcome.status,
        "location": record,
        "scan_summary": {
            "received": filtered.received_count,
            "usable": len(filtered.usable_aps),
            "duplicates_removed": filtered.duplicates_removed,
            "rejected": filtered.rejected_counts,
        },
    }


@router.get("/device/{device_id}/location/latest")
async def get_latest_location(
    device_id: str,
    stale_after_sec: int = Query(default=300, ge=30, le=86400),
    db: LocationDatabase = Depends(get_db),
) -> dict:
    latest_valid = db.get_latest_valid_location(device_id, stale_after_sec=stale_after_sec)
    latest_attempt = db.get_latest_attempt(device_id, stale_after_sec=stale_after_sec)

    if not latest_valid:
        return {
            "available": False,
            "message": "LOCATION UNAVAILABLE — INSUFFICIENT WI-FI DATA",
            "location": None,
            "last_attempt": latest_attempt,
        }

    return {
        "available": True,
        "message": "Last known Wi-Fi estimate (stale)" if latest_valid["is_stale"] else "Latest Wi-Fi positioning estimate",
        "location": latest_valid,
        "last_attempt": latest_attempt,
    }


@router.get("/device/{device_id}/location/history")
async def get_location_history(
    device_id: str,
    limit: int = Query(default=50, ge=1, le=200),
    include_failed: bool = Query(default=False),
    db: LocationDatabase = Depends(get_db),
) -> dict:
    items = db.get_location_history(device_id, limit=limit, valid_only=not include_failed)
    return {
        "device_id": device_id,
        "count": len(items),
        "history": items,
    }


@router.post("/device/{device_id}/location/locate-request")
async def request_manual_locate(
    device_id: str,
    db: LocationDatabase = Depends(get_db),
) -> dict:
    req = db.set_locate_request(device_id, status="PENDING")
    return {
        "ok": True,
        "message": "Locate request queued. ESP32 will upload on its next Wi-Fi scan cycle.",
        "request": req,
    }


@router.get("/devices/locations")
async def list_all_device_locations(
    stale_after_sec: int = Query(default=300, ge=30, le=86400),
    db=Depends(get_db),
) -> dict:
    devices = db.list_devices_with_latest_location(stale_after_sec=stale_after_sec)
    return {
        "ok": True,
        "count": len(devices),
        "devices": devices,
    }


@router.post("/device/location/manual")
async def register_manual_usb_location(
    payload: ManualLocationRequest,
    db=Depends(get_db),
) -> dict:
    dev_id = payload.device_id.strip()
    if not DEVICE_ID_REGEX.match(dev_id):
        raise HTTPException(status_code=400, detail="device_id must contain only letters, digits, '_' or '-'")
    if hasattr(db, "upsert_device"):
        db.upsert_device(dev_id, name=payload.label or f"WaveGuard ESP32 ({dev_id})", status="online")
    record = db.insert_location(
        device_id=dev_id,
        latitude=payload.latitude,
        longitude=payload.longitude,
        accuracy_m=payload.accuracy_m,
        source="MANUAL_REFERENCE",
        ap_count=0,
        confidence="MEDIUM_CONFIDENCE",
        status="OK",
        diagnostic_message=payload.note or "USB-connected manual reference coordinate (not GPS/Wi-Fi fix).",
    )
    return {"ok": True, "location": record}
