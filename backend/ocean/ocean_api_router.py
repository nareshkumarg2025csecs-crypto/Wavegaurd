"""FastAPI router exposing unified WAVEGUARD oceanographic endpoints (/api/ocean/*)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request

from .ais_service import GlobalAISService
from .ocean_data_service import OceanDataService
from .ocean_metadata import DEFAULT_REGION

router = APIRouter(prefix="/api/ocean", tags=["Ocean Data"])


def get_ocean_service(request: Request) -> OceanDataService:
    svc = getattr(request.app.state, "ocean_service", None)
    if svc is None:
        svc = OceanDataService()
        request.app.state.ocean_service = svc
    return svc


def get_ais_service(request: Request) -> GlobalAISService:
    svc = getattr(request.app.state, "ais_service", None)
    if svc is None:
        svc = GlobalAISService()
        request.app.state.ais_service = svc
    return svc


@router.get("/status")
async def ocean_status(svc: OceanDataService = Depends(get_ocean_service)) -> dict:
    return svc.get_status()


@router.get("/datasets")
async def ocean_datasets(svc: OceanDataService = Depends(get_ocean_service)) -> dict:
    return svc.get_datasets()


@router.get("/metadata")
async def ocean_metadata(svc: OceanDataService = Depends(get_ocean_service)) -> dict:
    return svc.get_datasets()


@router.get("/bathymetry")
async def ocean_bathymetry(svc: OceanDataService = Depends(get_ocean_service)) -> dict:
    return svc.get_bathymetry()


@router.get("/waves")
async def ocean_waves(
    lat: float = Query(default=DEFAULT_REGION["center_lat"], ge=-90.0, le=90.0),
    lon: float = Query(default=DEFAULT_REGION["center_lon"], ge=-180.0, le=180.0),
    forecast_days: int = Query(default=3, ge=1, le=7),
    svc: OceanDataService = Depends(get_ocean_service),
) -> dict:
    return await svc.get_waves(lat, lon, forecast_days)


@router.get("/forecast")
async def ocean_forecast(
    lat: float = Query(default=DEFAULT_REGION["center_lat"], ge=-90.0, le=90.0),
    lon: float = Query(default=DEFAULT_REGION["center_lon"], ge=-180.0, le=180.0),
    forecast_days: int = Query(default=3, ge=1, le=7),
    svc: OceanDataService = Depends(get_ocean_service),
) -> dict:
    return await svc.get_waves(lat, lon, forecast_days)


@router.get("/timeseries")
async def ocean_timeseries(
    lat: float = Query(default=DEFAULT_REGION["center_lat"], ge=-90.0, le=90.0),
    lon: float = Query(default=DEFAULT_REGION["center_lon"], ge=-180.0, le=180.0),
    days: int = Query(default=3, ge=1, le=7),
    svc: OceanDataService = Depends(get_ocean_service),
) -> dict:
    return await svc.get_waves(lat, lon, days)


@router.get("/available-dates")
async def ocean_available_dates(
    lat: float = Query(default=DEFAULT_REGION["center_lat"], ge=-90.0, le=90.0),
    lon: float = Query(default=DEFAULT_REGION["center_lon"], ge=-180.0, le=180.0),
    svc: OceanDataService = Depends(get_ocean_service),
) -> dict:
    w = await svc.get_waves(lat, lon, 3)
    return {
        "ok": w.get("ok", False),
        "source": w.get("dataset", {}).get("name"),
        "data_type": "FORECAST",
        "available_timestamps": w.get("available_timestamps", []),
    }


@router.get("/currents")
async def ocean_currents(
    lat_min: float = Query(default=DEFAULT_REGION["lat_min"], ge=-90.0, le=90.0),
    lat_max: float = Query(default=DEFAULT_REGION["lat_max"], ge=-90.0, le=90.0),
    lon_min: float = Query(default=DEFAULT_REGION["lon_min"], ge=-180.0, le=180.0),
    lon_max: float = Query(default=DEFAULT_REGION["lon_max"], ge=-180.0, le=180.0),
    depth_m: int = Query(default=0, ge=0, le=5000),
    svc: OceanDataService = Depends(get_ocean_service),
) -> dict:
    try:
        return await svc.get_currents(lat_min, lat_max, lon_min, lon_max, depth_m)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/temperature")
async def ocean_temperature(
    lat_min: float = Query(default=DEFAULT_REGION["lat_min"], ge=-90.0, le=90.0),
    lat_max: float = Query(default=DEFAULT_REGION["lat_max"], ge=-90.0, le=90.0),
    lon_min: float = Query(default=DEFAULT_REGION["lon_min"], ge=-180.0, le=180.0),
    lon_max: float = Query(default=DEFAULT_REGION["lon_max"], ge=-180.0, le=180.0),
    svc: OceanDataService = Depends(get_ocean_service),
) -> dict:
    try:
        return await svc.get_temperature(lat_min, lat_max, lon_min, lon_max)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/salinity")
async def ocean_salinity(
    lat_min: float = Query(default=DEFAULT_REGION["lat_min"], ge=-90.0, le=90.0),
    lat_max: float = Query(default=DEFAULT_REGION["lat_max"], ge=-90.0, le=90.0),
    lon_min: float = Query(default=DEFAULT_REGION["lon_min"], ge=-180.0, le=180.0),
    lon_max: float = Query(default=DEFAULT_REGION["lon_max"], ge=-180.0, le=180.0),
    svc: OceanDataService = Depends(get_ocean_service),
) -> dict:
    try:
        return await svc.get_salinity(lat_min, lat_max, lon_min, lon_max)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/chlorophyll")
async def ocean_chlorophyll(
    lat_min: float = Query(default=DEFAULT_REGION["lat_min"], ge=-90.0, le=90.0),
    lat_max: float = Query(default=DEFAULT_REGION["lat_max"], ge=-90.0, le=90.0),
    lon_min: float = Query(default=DEFAULT_REGION["lon_min"], ge=-180.0, le=180.0),
    lon_max: float = Query(default=DEFAULT_REGION["lon_max"], ge=-180.0, le=180.0),
    svc: OceanDataService = Depends(get_ocean_service),
) -> dict:
    try:
        return await svc.get_chlorophyll(lat_min, lat_max, lon_min, lon_max)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/sea-level")
async def ocean_sea_level(svc: OceanDataService = Depends(get_ocean_service)) -> dict:
    return svc.get_sea_level()


@router.get("/observations")
async def ocean_observations(svc: OceanDataService = Depends(get_ocean_service)) -> dict:
    return svc.get_observations()


@router.get("/wind")
async def ocean_wind(
    lat: float = Query(default=DEFAULT_REGION["center_lat"], ge=-90.0, le=90.0),
    lon: float = Query(default=DEFAULT_REGION["center_lon"], ge=-180.0, le=180.0),
    forecast_days: int = Query(default=3, ge=1, le=7),
    svc: OceanDataService = Depends(get_ocean_service),
) -> dict:
    return await svc.get_wind(lat, lon, forecast_days)


@router.get("/wind-grid")
async def ocean_wind_grid(
    lat_min: float = Query(default=DEFAULT_REGION["lat_min"], ge=-90.0, le=90.0),
    lat_max: float = Query(default=DEFAULT_REGION["lat_max"], ge=-90.0, le=90.0),
    lon_min: float = Query(default=DEFAULT_REGION["lon_min"], ge=-180.0, le=180.0),
    lon_max: float = Query(default=DEFAULT_REGION["lon_max"], ge=-180.0, le=180.0),
    svc: OceanDataService = Depends(get_ocean_service),
) -> dict:
    try:
        return await svc.get_wind_grid(lat_min, lat_max, lon_min, lon_max)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/vessels/live")
async def ocean_vessels_live(
    mode: str = Query(default="world"),
    bbox: str | None = Query(default=None, description="minLat,minLon,maxLat,maxLon (<=100 sq deg)"),
    max_age: str = Query(default="6h"),
    moving_only: bool = Query(default=False),
    limit: int = Query(default=3500, ge=50, le=4000),
    svc: GlobalAISService = Depends(get_ais_service),
) -> dict:
    try:
        return await svc.get_live_vessels(
            mode=mode,
            bbox=bbox,
            max_age=max_age,
            moving_only=moving_only,
            limit=limit,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/vessels/stats")
async def ocean_vessels_stats(svc: GlobalAISService = Depends(get_ais_service)) -> dict:
    return await svc.get_stats()


@router.get("/vessels/{mmsi}/track")
async def ocean_vessel_track(
    mmsi: int = Path(..., ge=10000000, le=999999999),
    svc: GlobalAISService = Depends(get_ais_service),
) -> dict:
    return await svc.get_vessel_track(mmsi)
