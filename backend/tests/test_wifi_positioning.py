"""Automated tests for WAVEGUARD ESP32 Wi-Fi Positioning System."""
from __future__ import annotations

import asyncio
import os
import tempfile
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from fastapi.testclient import TestClient

from backend.location_models import LocationDatabase
from backend.main import create_app
from backend.wifi_geolocation_service import (
    WifiGeolocationService,
    build_google_payload,
    classify_confidence,
    detect_implausible_jump,
)
from backend.wifi_scanner_data import (
    WifiAccessPointInput,
    filter_and_sort_access_points,
    is_usable_stationary_bssid,
    normalize_bssid,
)


def make_temp_db() -> LocationDatabase:
    tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
    tmp.close()
    return LocationDatabase(db_path=tmp.name)


def test_bssid_normalization_and_validation():
    assert normalize_bssid("aa-bb-cc-dd-ee-01") == "AA:BB:CC:DD:EE:01"
    with pytest.raises(ValueError):
        normalize_bssid("not-a-mac")

    assert is_usable_stationary_bssid("00:00:00:00:00:00")[0] is False
    assert is_usable_stationary_bssid("FF:FF:FF:FF:FF:FF")[0] is False
    assert is_usable_stationary_bssid("01:00:5E:00:00:01")[0] is False  # multicast
    assert is_usable_stationary_bssid("02:AA:BB:CC:DD:EE")[0] is False  # locally administered
    assert is_usable_stationary_bssid("00:1A:2B:3C:4D:5E") == (True, None)


def test_rssi_and_channel_validation():
    ap = WifiAccessPointInput(bssid="00:1A:2B:3C:4D:5E", rssi=-55, channel=6)
    assert ap.rssi == -55
    with pytest.raises(ValueError):
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:5E", rssi=5, channel=6)
    with pytest.raises(ValueError):
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:5E", rssi=-60, channel=200)


def test_duplicate_removal_and_sorting():
    aps = [
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:01", rssi=-80, channel=1),
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:01", rssi=-50, channel=1),
        WifiAccessPointInput(bssid="02:1A:2B:3C:4D:99", rssi=-40, channel=6),  # locally admin -> rejected
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:02", rssi=-62, channel=11),
    ]
    res = filter_and_sort_access_points(aps)
    assert res.duplicates_removed == 1
    assert res.rejected_counts.get("locally_administered_mac") == 1
    assert [a.bssid for a in res.usable_aps] == ["00:1A:2B:3C:4D:01", "00:1A:2B:3C:4D:02"]
    assert res.usable_aps[0].rssi == -50


def test_google_payload_formatting_disables_ip_fallback():
    aps = [
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:01", rssi=-48, channel=6),
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:02", rssi=-65, channel=11),
    ]
    body = build_google_payload(aps)
    assert body["considerIp"] is False
    assert body["wifiAccessPoints"][0] == {"macAddress": "00:1A:2B:3C:4D:01", "signalStrength": -48, "channel": 6}


def test_insufficient_access_points():
    svc = WifiGeolocationService(api_key="test-key", mock_mode=False)
    out = asyncio.run(svc.locate([WifiAccessPointInput(bssid="00:1A:2B:3C:4D:01", rssi=-50, channel=1)]))
    assert out.ok is False
    assert out.status == "INSUFFICIENT_APS"
    assert out.confidence == "UNAVAILABLE"


def test_missing_api_key_config_error():
    svc = WifiGeolocationService(api_key="", mock_mode=False)
    aps = [
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:01", rssi=-50, channel=1),
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:02", rssi=-60, channel=6),
    ]
    out = asyncio.run(svc.locate(aps))
    assert out.ok is False
    assert out.status == "CONFIG_ERROR"


def test_google_success_response():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"location": {"lat": 12.9716, "lng": 77.5946}, "accuracy": 28.5})

    svc = WifiGeolocationService(api_key="fake-key", mock_mode=False, transport=httpx.MockTransport(handler))
    aps = [
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:01", rssi=-48, channel=1),
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:02", rssi=-55, channel=6),
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:03", rssi=-62, channel=11),
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:04", rssi=-70, channel=1),
    ]
    out = asyncio.run(svc.locate(aps))
    assert out.ok is True
    assert out.status == "OK"
    assert out.source == "WIFI_GEOLOCATION"
    assert out.confidence == "HIGH_CONFIDENCE"
    assert out.latitude == 12.9716
    assert out.accuracy_m == 28.5


def test_google_invalid_key_and_network_error():
    def bad_key_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(403, json={"error": {"message": "API key not valid."}})

    svc1 = WifiGeolocationService(api_key="bad", mock_mode=False, transport=httpx.MockTransport(bad_key_handler), max_retries=0)
    aps = [
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:01", rssi=-48, channel=1),
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:02", rssi=-60, channel=6),
    ]
    out1 = asyncio.run(svc1.locate(aps))
    assert out1.ok is False and out1.status == "CONFIG_ERROR"

    def offline_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Network unreachable")

    svc2 = WifiGeolocationService(api_key="good", mock_mode=False, transport=httpx.MockTransport(offline_handler), max_retries=0)
    out2 = asyncio.run(svc2.locate(aps))
    assert out2.ok is False and out2.status == "NETWORK_ERROR"


def test_mock_mode_labels_simulated_never_wifi():
    svc = WifiGeolocationService(api_key="", mock_mode=True)
    aps = [
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:01", rssi=-48, channel=1),
        WifiAccessPointInput(bssid="00:1A:2B:3C:4D:02", rssi=-60, channel=6),
    ]
    out = asyncio.run(svc.locate(aps))
    assert out.source == "SIMULATED"
    assert out.status == "SIMULATED"


def test_confidence_and_jump_detection():
    assert classify_confidence(4, 30.0) == "HIGH_CONFIDENCE"
    assert classify_confidence(2, 95.0) == "MEDIUM_CONFIDENCE"
    assert classify_confidence(2, 420.0) == "LOW_CONFIDENCE"
    assert classify_confidence(1, 20.0) == "UNAVAILABLE"
    assert detect_implausible_jump(12.97, 77.59, 13.05, 77.59) is True
    assert detect_implausible_jump(12.97, 77.59, 12.9702, 77.5902) is False


def test_end_to_end_api_auth_storage_and_staleness(monkeypatch):
    monkeypatch.setenv("DEVICE_API_KEY", "unit-test-secret")
    db = make_temp_db()

    def ok_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"location": {"lat": 12.9716, "lng": 77.5946}, "accuracy": 40.0})

    geo = WifiGeolocationService(api_key="unit-google-key", mock_mode=False, transport=httpx.MockTransport(ok_handler))
    client = TestClient(create_app(db=db, geo_service=geo))

    # Empty state returns UNAVAILABLE (never fake Chennai coords!)
    empty = client.get("/api/v1/device/WAVEGUARD_001/location/latest")
    assert empty.status_code == 200
    assert empty.json()["available"] is False
    assert "LOCATION UNAVAILABLE" in empty.json()["message"]

    # Unauthenticated device rejected (401)
    unauth = client.post(
        "/api/v1/device/location/wifi-scan",
        json={"device_id": "WAVEGUARD_001", "access_points": []},
    )
    assert unauth.status_code == 401

    # Valid authenticated scan stores record & never exposes raw BSSIDs
    old_ts = (datetime.now(timezone.utc) - timedelta(minutes=20)).isoformat().replace("+00:00", "Z")
    ok = client.post(
        "/api/v1/device/location/wifi-scan",
        headers={"x-device-key": "unit-test-secret"},
        json={
            "device_id": "WAVEGUARD_001",
            "timestamp": old_ts,
            "access_points": [
                {"bssid": "00:1A:2B:3C:4D:01", "rssi": -50, "channel": 6},
                {"bssid": "00:1A:2B:3C:4D:02", "rssi": -66, "channel": 11},
            ],
        },
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["ok"] is True
    assert body["location"]["source"] == "WIFI_GEOLOCATION"
    assert "00:1A:2B:3C:4D:01" not in str(body["location"])

    # Stale timestamp flagged properly
    latest = client.get("/api/v1/device/WAVEGUARD_001/location/latest?stale_after_sec=300").json()
    assert latest["available"] is True
    assert latest["location"]["is_stale"] is True

    # History & locate-request work
    hist = client.get("/api/v1/device/WAVEGUARD_001/location/history").json()
    assert hist["count"] == 1
    req = client.post("/api/v1/device/WAVEGUARD_001/location/locate-request").json()
    assert req["ok"] is True
    os.unlink(db.db_path)
