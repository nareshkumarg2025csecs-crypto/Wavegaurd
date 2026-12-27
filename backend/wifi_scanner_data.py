"""Strict validation and normalization for ESP32 Wi-Fi scan payloads."""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import List, Optional, Tuple

from pydantic import BaseModel, Field, field_validator

BSSID_REGEX = re.compile(r"^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$")
DEVICE_ID_REGEX = re.compile(r"^[A-Za-z0-9_-]{3,48}$")


def normalize_bssid(raw: str) -> str:
    """Normalize MAC separators (- or :) into uppercase colon-separated form."""
    cleaned = raw.strip().replace("-", ":").upper()
    if not BSSID_REGEX.match(cleaned):
        raise ValueError(f"Invalid BSSID format: {raw!r}")
    return cleaned


def is_usable_stationary_bssid(bssid: str) -> Tuple[bool, Optional[str]]:
    """Reject zero, broadcast, multicast, and locally administered MACs.

    Google Geolocation API relies on stationary AP BSSIDs; phone hotspots and
    privacy-randomized addresses have the locally-administered bit (0x02) set.
    """
    try:
        norm = normalize_bssid(bssid)
    except ValueError:
        return False, "invalid_format"

    octets = [int(p, 16) for p in norm.split(":")]
    if all(o == 0x00 for o in octets):
        return False, "zero_mac"
    if all(o == 0xFF for o in octets):
        return False, "broadcast_mac"
    if octets[0] & 0x01:
        return False, "multicast_mac"
    if octets[0] & 0x02:
        return False, "locally_administered_mac"
    return True, None


class WifiAccessPointInput(BaseModel):
    bssid: str = Field(..., min_length=17, max_length=17, description="AP MAC/BSSID")
    rssi: int = Field(..., ge=-120, le=0, description="Signal strength in dBm")
    channel: Optional[int] = Field(default=None, ge=1, le=165, description="Wi-Fi channel")

    @field_validator("bssid")
    @classmethod
    def check_bssid(cls, v: str) -> str:
        return normalize_bssid(v)


class WifiScanRequest(BaseModel):
    device_id: str = Field(..., min_length=3, max_length=48)
    timestamp: Optional[str] = Field(default=None, max_length=64)
    access_points: List[WifiAccessPointInput] = Field(..., max_length=64)

    @field_validator("device_id")
    @classmethod
    def check_device_id(cls, v: str) -> str:
        if not DEVICE_ID_REGEX.match(v.strip()):
            raise ValueError("device_id must contain only letters, digits, '_' or '-'")
        return v.strip()

    @field_validator("timestamp")
    @classmethod
    def check_timestamp(cls, v: Optional[str]) -> Optional[str]:
        if v is None or v.strip() == "":
            return None
        try:
            iso = v.strip().replace("Z", "+00:00")
            parsed = datetime.fromisoformat(iso)
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=timezone.utc)
            return parsed.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
        except ValueError as exc:
            raise ValueError(f"Invalid ISO-8601 timestamp: {v!r}") from exc


class FilteredScanResult(BaseModel):
    usable_aps: List[WifiAccessPointInput]
    received_count: int
    rejected_counts: dict[str, int]
    duplicates_removed: int


def filter_and_sort_access_points(
    aps: List[WifiAccessPointInput], max_aps: int = 12
) -> FilteredScanResult:
    """Validate, drop unusable/duplicate BSSIDs (keeping strongest RSSI), and sort."""
    rejected: dict[str, int] = {}
    best_by_bssid: dict[str, WifiAccessPointInput] = {}
    duplicates_removed = 0

    for ap in aps:
        usable, reason = is_usable_stationary_bssid(ap.bssid)
        if not usable:
            key = reason or "unusable"
            rejected[key] = rejected.get(key, 0) + 1
            continue

        if ap.bssid in best_by_bssid:
            duplicates_removed += 1
            if ap.rssi > best_by_bssid[ap.bssid].rssi:
                best_by_bssid[ap.bssid] = ap
        else:
            best_by_bssid[ap.bssid] = ap

    sorted_aps = sorted(best_by_bssid.values(), key=lambda x: x.rssi, reverse=True)
    return FilteredScanResult(
        usable_aps=sorted_aps[:max_aps],
        received_count=len(aps),
        rejected_counts=rejected,
        duplicates_removed=duplicates_removed,
    )
