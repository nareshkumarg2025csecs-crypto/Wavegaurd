"""Reproducible regional GEBCO_2026 NetCDF/GeoTIFF crop & JSON exporter.

Usage (after downloading a regional subset from https://download.gebco.net/):
    pip install xarray netCDF4 rasterio numpy
    python -m backend.ocean.ingest_gebco path/to/gebco_2026_bay_of_bengal.nc \\
        --lat-min 10 --lat-max 16 --lon-min 78.5 --lon-max 85.5 \\
        --out backend/ocean_cache_data/gebco_regional_mesh.json
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path


def ingest_netcdf(src: Path, lat_min: float, lat_max: float, lon_min: float, lon_max: float, stride: int, out: Path) -> None:
    import xarray as xr  # type: ignore

    ds = xr.open_dataset(src)
    sub = ds["elevation"].sel(lat=slice(lat_min, lat_max), lon=slice(lon_min, lon_max))
    sub = sub.isel(lat=slice(None, None, stride), lon=slice(None, None, stride))

    lats = [round(float(x), 4) for x in sub["lat"].values]
    lons = [round(float(x), 4) for x in sub["lon"].values]
    elev = [[round(float(v), 1) for v in row] for row in sub.values]

    payload = {
        "source": "GEBCO_2026 local NetCDF subset",
        "units": "m (negative below sea level)",
        "bbox": {"lat_min": lat_min, "lat_max": lat_max, "lon_min": lon_min, "lon_max": lon_max},
        "lats": lats,
        "lons": lons,
        "elevation_m": elev,
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload), encoding="utf-8")
    print(f"Exported {len(lats)}x{len(lons)} bathymetry mesh -> {out}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Crop a local GEBCO NetCDF subset for WAVEGUARD 3D terrain.")
    parser.add_argument("input_nc", type=Path)
    parser.add_argument("--lat-min", type=float, default=10.0)
    parser.add_argument("--lat-max", type=float, default=16.0)
    parser.add_argument("--lon-min", type=float, default=78.5)
    parser.add_argument("--lon-max", type=float, default=85.5)
    parser.add_argument("--stride", type=int, default=4)
    parser.add_argument("--out", type=Path, default=Path("backend/ocean_cache_data/gebco_regional_mesh.json"))
    args = parser.parse_args()
    ingest_netcdf(args.input_nc, args.lat_min, args.lat_max, args.lon_min, args.lon_max, args.stride, args.out)


if __name__ == "__main__":
    main()
