"""WAVEGUARD FastAPI Entrypoint (MySQL Users + ESP32 Wi-Fi Positioning)."""
from __future__ import annotations

import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .auth_router import router as auth_router
from .location_models import LocationDatabase
from .location_router import SlidingWindowRateLimiter, router as location_router
from .ocean.ocean_api_router import router as ocean_router
from .ocean.ocean_data_service import OceanDataService
from .mobile_router import router as mobile_router
from .reports_router import router as reports_router
from .tsunami_router import router as tsunami_router
from .wifi_geolocation_service import WifiGeolocationService

load_dotenv()


def _create_default_db():
    engine = os.getenv("DB_ENGINE", "mysql").strip().lower()
    if engine == "mysql":
        from .mysql_db import MySQLDatabase
        return MySQLDatabase()
    return LocationDatabase()


def create_app(
    *,
    db=None,
    geo_service: WifiGeolocationService | None = None,
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if not hasattr(app.state, "location_db") or app.state.location_db is None:
            app.state.location_db = _create_default_db()
        if not hasattr(app.state, "geo_service") or app.state.geo_service is None:
            app.state.geo_service = WifiGeolocationService()
        if not hasattr(app.state, "rate_limiter") or app.state.rate_limiter is None:
            app.state.rate_limiter = SlidingWindowRateLimiter(max_requests=30, window_sec=60.0)
        if not hasattr(app.state, "ocean_service") or app.state.ocean_service is None:
            app.state.ocean_service = OceanDataService()
        yield

    app = FastAPI(
        title="WAVEGUARD API (MySQL + Wi-Fi Positioning)",
        version="1.1.0",
        description="Stores ESP32 Wi-Fi positioning coordinates and operator login accounts in MySQL.",
        lifespan=lifespan,
    )

    if db is not None:
        app.state.location_db = db
    if geo_service is not None:
        app.state.geo_service = geo_service
    app.state.rate_limiter = SlidingWindowRateLimiter(max_requests=30, window_sec=60.0)

    origins = [
        o.strip()
        for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
        if o.strip()
    ]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$",
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization", "x-device-key"],
    )

    app.include_router(auth_router)
    app.include_router(location_router)
    app.include_router(ocean_router)
    app.include_router(reports_router)
    app.include_router(mobile_router)
    app.include_router(tsunami_router)
    return app


app = create_app()
