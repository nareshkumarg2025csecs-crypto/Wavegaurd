"""Unit tests for WAVEGUARD unified ocean data backend."""
from __future__ import annotations

import math
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.main import create_app
from backend.ocean.ocean_cache import OceanCache
from backend.ocean.ocean_data_processor import (
    compute_grid_stats,
    kelvin_to_celsius,
    kmh_to_ms,
    speed_dir_to_uv,
    uv_to_speed_dir,
    validate_bbox,
)


def test_kelvin_and_speed_conversions() -> None:
    assert kelvin_to_celsius(300.9) == pytest.approx(27.75, abs=0.01)
    assert kelvin_to_celsius(None) is None
    assert kmh_to_ms(3.6) == pytest.approx(1.0, abs=0.001)
    u, v = speed_dir_to_uv(1.0, 90.0)
    assert u == pytest.approx(1.0, abs=0.001)
    assert v == pytest.approx(0.0, abs=0.001)
    spd, deg = uv_to_speed_dir(0.0, -1.0)
    assert spd == pytest.approx(1.0, abs=0.001)
    assert deg == pytest.approx(180.0, abs=0.1)


def test_bbox_validation_rejects_global_request() -> None:
    assert validate_bbox(10.0, 16.0, 78.5, 85.5) == (10.0, 16.0, 78.5, 85.5)
    with pytest.raises(ValueError):
        validate_bbox(-80.0, 80.0, -100.0, 100.0)
    with pytest.raises(ValueError):
        validate_bbox(16.0, 10.0, 78.5, 85.5)


def test_grid_stats_preserves_missing_cells() -> None:
    stats = compute_grid_stats(
        [{"value": 28.0}, {"value": None}, {"value": 30.0}, {"value": math.nan}],
        "value",
    )
    assert stats["total_cells"] == 4
    assert stats["valid_cells"] == 2
    assert stats["missing_cells"] == 2
    assert stats["min"] == 28.0
    assert stats["max"] == 30.0
    assert stats["mean"] == 29.0


def test_cache_roundtrip_and_stale_fallback(tmp_path: Path) -> None:
    cache = OceanCache(cache_dir=tmp_path)
    cache.set("k1", {"ok": True, "value": 42}, stored_at="2026-12-27T00:00:00Z")
    fresh = cache.get("k1", ttl_sec=60)
    assert fresh is not None
    assert fresh["value"] == 42
    assert fresh["cached"] is True
    assert fresh["cache_stale"] is False
    expired = cache.get("k1", ttl_sec=-1, allow_stale=False)
    assert expired is None
    stale = cache.get("k1", ttl_sec=-1, allow_stale=True)
    assert stale is not None
    assert stale["cache_stale"] is True


def test_ocean_status_and_honest_credential_gates() -> None:
    app = create_app()
    client = TestClient(app)

    st = client.get("/api/ocean/status")
    assert st.status_code == 200
    body = st.json()
    assert body["ok"] is True
    assert body["sources"]["gebco_2026_wms"]["status"] == "LIVE"
    assert body["sources"]["noaa_sst_blended"]["status"] == "LIVE"
    assert body["sources"]["noaa_chlorophyll_viirs"]["status"] == "LIVE"
    assert body["sources"]["noaa_salinity_smap"]["status"] == "LIVE"

    bathy = client.get("/api/ocean/bathymetry")
    assert bathy.status_code == 200
    assert bathy.json()["dataset"]["wms_layers"]["relief"] == "GEBCO_LATEST"

    # Subsurface currents honestly require Copernicus credentials (never fabricated!)
    sub = client.get("/api/ocean/currents?depth_m=100")
    assert sub.status_code == 200
    assert sub.json()["ok"] is False
    assert "CREDENTIALS" in sub.json()["status"]

    # Sea level & historical in-situ also report honest credential status
    sla = client.get("/api/ocean/sea-level")
    assert sla.status_code == 200
    assert sla.json()["ok"] is False
    obs = client.get("/api/ocean/observations")
    assert obs.status_code == 200
    assert obs.json()["ok"] is False
