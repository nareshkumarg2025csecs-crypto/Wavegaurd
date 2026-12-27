"""Google Geolocation API client & Location Reliability Engine.

Strict security & honesty rules:
- API key is read ONLY from environment variable GOOGLE_GEOLOCATION_API_KEY.
- `considerIp` is explicitly FALSE so server/IP location is NEVER misrepresented
  as Wi-Fi positioning.
- Mock/dev mode returns source="SIMULATED" (NEVER "WIFI_GEOLOCATION").
- Returns actual API accuracy radius; never fabricates coordinates.
"""
from __future__ import annotations

import asyncio
import logging
import os
from dataclasses import dataclass
from typing import List, Optional

import httpx

from .location_models import haversine_meters
from .wifi_scanner_data import WifiAccessPointInput

logger = logging.getLogger("waveguard.geolocation")

GOOGLE_GEOLOCATE_URL = "https://www.googleapis.com/geolocation/v1/geolocate"


@dataclass
class GeolocationOutcome:
    ok: bool
    status: str  # OK | SIMULATED | UNAVAILABLE | CONFIG_ERROR | API_ERROR | TIMEOUT | NETWORK_ERROR | RATE_LIMITED | INSUFFICIENT_APS
    source: str  # WIFI_GEOLOCATION | SIMULATED | IP_GEOLOCATION
    confidence: str  # HIGH_CONFIDENCE | MEDIUM_CONFIDENCE | LOW_CONFIDENCE | UNAVAILABLE
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    accuracy_m: Optional[float] = None
    diagnostic_message: str = ""


def build_google_payload(access_points: List[WifiAccessPointInput]) -> dict:
    """Format validated AP list for Google Geolocation API (considerIp=false)."""
    wifi_list = []
    for ap in access_points:
        entry = {
            "macAddress": ap.bssid,
            "signalStrength": int(ap.rssi),
        }
        if ap.channel is not None:
            entry["channel"] = int(ap.channel)
        wifi_list.append(entry)
    return {
        "considerIp": False,
        "wifiAccessPoints": wifi_list,
    }


def classify_confidence(ap_count: int, accuracy_m: Optional[float]) -> str:
    """Classify reliability using real AP count & returned accuracy radius (no fake %)."""
    if accuracy_m is None or ap_count < 2:
        return "UNAVAILABLE"
    if ap_count >= 4 and accuracy_m <= 50.0:
        return "HIGH_CONFIDENCE"
    if ap_count >= 2 and accuracy_m <= 150.0:
        return "MEDIUM_CONFIDENCE"
    return "LOW_CONFIDENCE"


def detect_implausible_jump(
    prev_lat: Optional[float],
    prev_lng: Optional[float],
    new_lat: float,
    new_lng: float,
    max_jump_m: float = 1500.0,
) -> bool:
    if prev_lat is None or prev_lng is None:
        return False
    return haversine_meters(prev_lat, prev_lng, new_lat, new_lng) > max_jump_m


class WifiGeolocationService:
    def __init__(
        self,
        api_key: Optional[str] = None,
        mock_mode: Optional[bool] = None,
        timeout_sec: float = 8.0,
        max_retries: int = 2,
        min_aps: int = 2,
        transport: Optional[httpx.AsyncBaseTransport] = None,
    ) -> None:
        self.api_key = api_key if api_key is not None else os.getenv("GOOGLE_GEOLOCATION_API_KEY", "").strip()
        if mock_mode is None:
            self.mock_mode = os.getenv("MOCK_GEOLOCATION_MODE", "false").lower() == "true"
        else:
            self.mock_mode = mock_mode
        self.timeout_sec = timeout_sec
        self.max_retries = max_retries
        self.min_aps = min_aps
        self.transport = transport

    async def locate(self, access_points: List[WifiAccessPointInput]) -> GeolocationOutcome:
        if len(access_points) < self.min_aps:
            return GeolocationOutcome(
                ok=False,
                status="INSUFFICIENT_APS",
                source="WIFI_GEOLOCATION",
                confidence="UNAVAILABLE",
                diagnostic_message=f"Need at least {self.min_aps} usable stationary Wi-Fi APs (got {len(access_points)}).",
            )

        # Clearly separated development mock mode (never claims real WIFI_GEOLOCATION)
        if self.mock_mode:
            return GeolocationOutcome(
                ok=True,
                status="SIMULATED",
                source="SIMULATED",
                confidence="LOW_CONFIDENCE",
                latitude=0.0,
                longitude=0.0,
                accuracy_m=120.0,
                diagnostic_message="MOCK_GEOLOCATION_MODE is enabled (simulated placeholder, NOT live Wi-Fi positioning).",
            )

        if not self.api_key:
            return GeolocationOutcome(
                ok=False,
                status="CONFIG_ERROR",
                source="WIFI_GEOLOCATION",
                confidence="UNAVAILABLE",
                diagnostic_message="GOOGLE_GEOLOCATION_API_KEY is not configured on the backend server.",
            )

        payload = build_google_payload(access_points)
        params = {"key": self.api_key}

        last_err = ""
        for attempt in range(self.max_retries + 1):
            try:
                async with httpx.AsyncClient(timeout=self.timeout_sec, transport=self.transport) as client:
                    resp = await client.post(GOOGLE_GEOLOCATE_URL, params=params, json=payload)

                if resp.status_code == 200:
                    data = resp.json()
                    loc = data.get("location") or {}
                    lat = loc.get("lat")
                    lng = loc.get("lng")
                    acc = data.get("accuracy")
                    if lat is None or lng is None or acc is None:
                        return GeolocationOutcome(
                            ok=False,
                            status="API_ERROR",
                            source="WIFI_GEOLOCATION",
                            confidence="UNAVAILABLE",
                            diagnostic_message="Geolocation API response missing location or accuracy fields.",
                        )
                    conf = classify_confidence(len(access_points), float(acc))
                    return GeolocationOutcome(
                        ok=True,
                        status="OK",
                        source="WIFI_GEOLOCATION",
                        confidence=conf,
                        latitude=float(lat),
                        longitude=float(lng),
                        accuracy_m=float(acc),
                        diagnostic_message=f"Positioned using {len(access_points)} stationary Wi-Fi APs.",
                    )

                # Non-retryable client errors
                if resp.status_code in (400, 403):
                    msg = _extract_google_error(resp)
                    logger.warning("Google Geolocation API client error %s: %s", resp.status_code, msg)
                    status_code_label = "CONFIG_ERROR" if resp.status_code == 403 else "API_ERROR"
                    return GeolocationOutcome(
                        ok=False,
                        status=status_code_label,
                        source="WIFI_GEOLOCATION",
                        confidence="UNAVAILABLE",
                        diagnostic_message=msg,
                    )

                if resp.status_code == 404:
                    return GeolocationOutcome(
                        ok=False,
                        status="UNAVAILABLE",
                        source="WIFI_GEOLOCATION",
                        confidence="UNAVAILABLE",
                        diagnostic_message="No matching location found for scanned Wi-Fi access points.",
                    )

                if resp.status_code == 429:
                    last_err = "Google Geolocation API rate limit exceeded (HTTP 429)."
                    if attempt < self.max_retries:
                        await asyncio.sleep(0.5 * (2 ** attempt))
                        continue
                    return GeolocationOutcome(
                        ok=False,
                        status="RATE_LIMITED",
                        source="WIFI_GEOLOCATION",
                        confidence="UNAVAILABLE",
                        diagnostic_message=last_err,
                    )

                last_err = f"Google Geolocation API HTTP {resp.status_code}."
                if attempt < self.max_retries:
                    await asyncio.sleep(0.4 * (2 ** attempt))
                    continue

            except httpx.TimeoutException:
                last_err = "Google Geolocation API request timed out."
                if attempt < self.max_retries:
                    await asyncio.sleep(0.4 * (2 ** attempt))
                    continue
                return GeolocationOutcome(
                    ok=False,
                    status="TIMEOUT",
                    source="WIFI_GEOLOCATION",
                    confidence="UNAVAILABLE",
                    diagnostic_message=last_err,
                )
            except httpx.RequestError as exc:
                last_err = f"Network unavailable while reaching Geolocation API: {type(exc).__name__}"
                if attempt < self.max_retries:
                    await asyncio.sleep(0.4 * (2 ** attempt))
                    continue
                return GeolocationOutcome(
                    ok=False,
                    status="NETWORK_ERROR",
                    source="WIFI_GEOLOCATION",
                    confidence="UNAVAILABLE",
                    diagnostic_message=last_err,
                )

        return GeolocationOutcome(
            ok=False,
            status="API_ERROR",
            source="WIFI_GEOLOCATION",
            confidence="UNAVAILABLE",
            diagnostic_message=last_err or "Geolocation API failed after retries.",
        )


def _extract_google_error(resp: httpx.Response) -> str:
    try:
        err = resp.json().get("error", {})
        message = str(err.get("message", f"HTTP {resp.status_code}"))
        # Never accidentally echo URLs or API key query parameters
        return message.replace("key=", "")[:200]
    except Exception:
        return f"Geolocation API rejected request (HTTP {resp.status_code})."
