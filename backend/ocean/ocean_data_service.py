"""Centralized Ocean Data Service orchestrating adapters, caching, and source status."""
from __future__ import annotations

import os
from typing import Any, Dict

from .ocean_adapters import (
    CredentialedSourceAdapter,
    GebcoAdapter,
    NoaaErddapAdapter,
    OpenMeteoMarineAdapter,
    OpenMeteoWindAdapter,
)
from .ocean_cache import OceanCache
from .ocean_metadata import DEFAULT_REGION, DEPTH_LEVEL_PRESETS_M, list_datasets


class OceanDataService:
    def __init__(self) -> None:
        self.cache = OceanCache()
        self.gebco = GebcoAdapter()
        self.open_meteo = OpenMeteoMarineAdapter(self.cache)
        self.wind = OpenMeteoWindAdapter(self.cache)
        self.noaa = NoaaErddapAdapter(self.cache)

    def get_status(self) -> Dict[str, Any]:
        copernicus_ok = bool(
            os.getenv("COPERNICUSMARINE_USERNAME", "").strip()
            and os.getenv("COPERNICUSMARINE_PASSWORD", "").strip()
        )
        earthdata_ok = bool(os.getenv("EARTHDATA_TOKEN", "").strip())
        gee_ok = bool(os.getenv("GEE_PROJECT_ID", "").strip())

        return {
            "ok": True,
            "default_region": DEFAULT_REGION,
            "depth_presets_m": DEPTH_LEVEL_PRESETS_M,
            "sources": {
                "gebco_2026_wms": {"status": "LIVE", "auth_required": False},
                "open_meteo_marine": {"status": "LIVE", "auth_required": False},
                "open_meteo_wind": {"status": "LIVE", "auth_required": False},
                "noaa_sst_blended": {"status": "LIVE", "auth_required": False},
                "noaa_chlorophyll_viirs": {"status": "LIVE", "auth_required": False},
                "noaa_salinity_smap": {"status": "LIVE", "auth_required": False},
                "copernicus_waves": {
                    "status": "CONFIGURED" if copernicus_ok else "CREDENTIALS_REQUIRED",
                    "auth_required": True,
                    "required_env": ["COPERNICUSMARINE_USERNAME", "COPERNICUSMARINE_PASSWORD"],
                },
                "copernicus_physics": {
                    "status": "CONFIGURED" if copernicus_ok else "CREDENTIALS_REQUIRED",
                    "auth_required": True,
                    "required_env": ["COPERNICUSMARINE_USERNAME", "COPERNICUSMARINE_PASSWORD"],
                },
                "copernicus_ocean_color": {
                    "status": "CONFIGURED" if copernicus_ok else "CREDENTIALS_REQUIRED",
                    "auth_required": True,
                    "required_env": ["COPERNICUSMARINE_USERNAME", "COPERNICUSMARINE_PASSWORD"],
                },
                "copernicus_insitu_waves": {
                    "status": "CONFIGURED" if copernicus_ok else "CREDENTIALS_REQUIRED",
                    "auth_required": True,
                    "required_env": ["COPERNICUSMARINE_USERNAME", "COPERNICUSMARINE_PASSWORD"],
                },
                "nasa_ocean_color": {
                    "status": "CONFIGURED" if earthdata_ok else "CREDENTIALS_REQUIRED",
                    "auth_required": True,
                    "required_env": ["EARTHDATA_TOKEN"],
                },
                "hycom_historical": {
                    "status": "ARCHIVED_CREDENTIALS_REQUIRED" if not gee_ok else "ARCHIVED_CONFIGURED",
                    "auth_required": True,
                    "required_env": ["GEE_PROJECT_ID"],
                },
            },
        }

    def get_datasets(self) -> Dict[str, Any]:
        return {
            "ok": True,
            "default_region": DEFAULT_REGION,
            "datasets": list_datasets(),
        }

    def get_bathymetry(self) -> Dict[str, Any]:
        return self.gebco.get_wms_info()

    async def get_waves(self, lat: float, lon: float, forecast_days: int = 3) -> Dict[str, Any]:
        return await self.open_meteo.get_point_forecast(lat, lon, forecast_days)

    async def get_wind(self, lat: float, lon: float, forecast_days: int = 3) -> Dict[str, Any]:
        return await self.wind.get_point_wind(lat, lon, forecast_days)

    async def get_wind_grid(
        self,
        lat_min: float,
        lat_max: float,
        lon_min: float,
        lon_max: float,
    ) -> Dict[str, Any]:
        return await self.wind.get_wind_vector_grid(lat_min, lat_max, lon_min, lon_max, grid_n=4)

    async def get_currents(
        self,
        lat_min: float,
        lat_max: float,
        lon_min: float,
        lon_max: float,
        depth_m: int = 0,
    ) -> Dict[str, Any]:
        if depth_m > 0:
            return CredentialedSourceAdapter.status_response(
                "copernicus_physics",
                f"Subsurface currents at {depth_m} m depth require Copernicus Marine GLOBAL_ANALYSISFORECAST_PHY_001_024 credentials (or HYCOM archive). Surface (0 m) currents are live via Open-Meteo Marine.",
            )
        return await self.open_meteo.get_current_vector_grid(lat_min, lat_max, lon_min, lon_max, grid_n=4)

    async def get_temperature(
        self,
        lat_min: float,
        lat_max: float,
        lon_min: float,
        lon_max: float,
    ) -> Dict[str, Any]:
        return await self.noaa.get_sst(lat_min, lat_max, lon_min, lon_max)

    async def get_salinity(
        self,
        lat_min: float,
        lat_max: float,
        lon_min: float,
        lon_max: float,
    ) -> Dict[str, Any]:
        return await self.noaa.get_salinity(lat_min, lat_max, lon_min, lon_max)

    async def get_chlorophyll(
        self,
        lat_min: float,
        lat_max: float,
        lon_min: float,
        lon_max: float,
    ) -> Dict[str, Any]:
        return await self.noaa.get_chlorophyll(lat_min, lat_max, lon_min, lon_max)

    def get_sea_level(self) -> Dict[str, Any]:
        return CredentialedSourceAdapter.status_response(
            "copernicus_physics",
            "Sea-level height (zos) requires Copernicus Marine GLOBAL_ANALYSISFORECAST_PHY_001_024 credentials. NOAA Blended SLA endpoint returned 404 in this environment.",
        )

    def get_observations(self) -> Dict[str, Any]:
        return CredentialedSourceAdapter.status_response(
            "copernicus_insitu_waves",
            "Historical moored-buoy wave observations (INSITU_GLO_WAV_DISCRETE_MY_013_045) require Copernicus Marine credentials and copernicusmarine toolbox.",
        )
