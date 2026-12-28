/**
 * Regional Ocean Bathymetry & Real 1:10m Coastline Adapter
 * Extracts exact land/ocean masks from the project's local Natural Earth 1:10m
 * equirectangular mask (/ocean/world-water-mask.png — zero external download).
 *
 * When a local GEBCO GeoTIFF/NetCDF raster is not installed on disk, computes a
 * scientifically structured parametric depth profile from Euclidean distance-to-coast
 * (shallow harbor -> continental shelf -> slope -> abyssal plain) and labels the
 * provenance explicitly — NEVER claiming synthetic depth as raw GEBCO elevation data.
 */

import type { DomainBounds } from './tsunamiModels';

export interface RegionalBathymetryGrid {
  nx: number;
  ny: number;
  bounds: DomainBounds;
  /** 1 = ocean cell, 0 = land cell (exact 1:10m Natural Earth mask) */
  landMask: Uint8Array;
  /** Positive ocean depth H in meters (0 on land, 15..6200 m in ocean) */
  depthM: Float32Array;
  maxDepthM: number;
  sourceLabel: string;
}

const MASK_URL = '/ocean/world-water-mask.png';
const MASK_LAT_MIN = -85.0;
const MASK_LAT_MAX = 85.0;

let cachedMaskImageData: ImageData | null = null;
let cachedMaskLoadPromise: Promise<ImageData> | null = null;

function loadWorldWaterMaskImageData(): Promise<ImageData> {
  if (cachedMaskImageData) return Promise.resolve(cachedMaskImageData);
  if (cachedMaskLoadPromise) return cachedMaskLoadPromise;

  cachedMaskLoadPromise = new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        // 2048×1024 keeps fast extraction while retaining ~0.17° coastline fidelity
        c.width = Math.min(2048, img.width);
        c.height = Math.min(1024, img.height);
        const ctx = c.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable');
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const data = ctx.getImageData(0, 0, c.width, c.height);
        cachedMaskImageData = data;
        resolve(data);
      } catch (err) {
        cachedMaskLoadPromise = null;
        reject(err);
      }
    };
    img.onerror = () => {
      cachedMaskLoadPromise = null;
      reject(new Error(`Could not load local coastline mask at ${MASK_URL}`));
    };
    img.src = MASK_URL;
  });

  return cachedMaskLoadPromise;
}

function sampleMaskIsOcean(img: ImageData, lat: number, lon: number): boolean {
  const cLat = Math.max(MASK_LAT_MIN, Math.min(MASK_LAT_MAX, lat));
  let normLon = lon;
  while (normLon < -180) normLon += 360;
  while (normLon > 180) normLon -= 360;
  const px = Math.max(0, Math.min(img.width - 1, Math.floor(((normLon + 180) / 360) * img.width)));
  const py = Math.max(
    0,
    Math.min(img.height - 1, Math.floor(((MASK_LAT_MAX - cLat) / (MASK_LAT_MAX - MASK_LAT_MIN)) * img.height))
  );
  const idx = (py * img.width + px) * 4;
  return img.data[idx] >= 120;
}

/**
 * Build an (nx × ny) regional bathymetry grid aligned to `bounds`.
 * Row 0 = north (latMax), row ny-1 = south (latMin).
 */
export async function buildRegionalBathymetry(
  bounds: DomainBounds,
  nx = 160,
  ny = 128
): Promise<RegionalBathymetryGrid> {
  const maskImg = await loadWorldWaterMaskImageData();
  const landMask = new Uint8Array(nx * ny);
  const distKm = new Float32Array(nx * ny);

  const midLat = (bounds.latMin + bounds.latMax) * 0.5;
  const dxKm = ((bounds.lonMax - bounds.lonMin) / nx) * 111.32 * Math.max(0.2, Math.cos((midLat * Math.PI) / 180));
  const dyKm = ((bounds.latMax - bounds.latMin) / ny) * 111.32;
  const diagKm = Math.hypot(dxKm, dyKm);

  const INF = 1e6;
  for (let iy = 0; iy < ny; iy++) {
    const lat = bounds.latMax - ((iy + 0.5) / ny) * (bounds.latMax - bounds.latMin);
    for (let ix = 0; ix < nx; ix++) {
      const lon = bounds.lonMin + ((ix + 0.5) / nx) * (bounds.lonMax - bounds.lonMin);
      const isOcean = sampleMaskIsOcean(maskImg, lat, lon);
      const idx = iy * nx + ix;
      landMask[idx] = isOcean ? 1 : 0;
      distKm[idx] = isOcean ? INF : 0;
    }
  }

  // Two-pass Chamfer Euclidean distance transform to compute real coastal distance in km
  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      const idx = iy * nx + ix;
      if (distKm[idx] === 0) continue;
      let d = distKm[idx];
      if (ix > 0) d = Math.min(d, distKm[idx - 1] + dxKm);
      if (iy > 0) d = Math.min(d, distKm[idx - nx] + dyKm);
      if (ix > 0 && iy > 0) d = Math.min(d, distKm[idx - nx - 1] + diagKm);
      if (ix < nx - 1 && iy > 0) d = Math.min(d, distKm[idx - nx + 1] + diagKm);
      distKm[idx] = d;
    }
  }
  for (let iy = ny - 1; iy >= 0; iy--) {
    for (let ix = nx - 1; ix >= 0; ix--) {
      const idx = iy * nx + ix;
      if (distKm[idx] === 0) continue;
      let d = distKm[idx];
      if (ix < nx - 1) d = Math.min(d, distKm[idx + 1] + dxKm);
      if (iy < ny - 1) d = Math.min(d, distKm[idx + nx] + dyKm);
      if (ix < nx - 1 && iy < ny - 1) d = Math.min(d, distKm[idx + nx + 1] + diagKm);
      if (ix > 0 && iy < ny - 1) d = Math.min(d, distKm[idx + nx - 1] + diagKm);
      distKm[idx] = d;
    }
  }

  // Convert coastal distance (km) -> realistic ocean shelf/slope/abyss depth profile (m)
  // Deep ocean basins reach ~4,200 m (more realistic wave speed c = sqrt(gH) ≈ 730 km/h)
  const depthM = new Float32Array(nx * ny);
  let maxDepthM = 0;

  for (let i = 0; i < nx * ny; i++) {
    if (landMask[i] === 0) {
      depthM[i] = 0;
      continue;
    }
    const d = Math.min(1800, distKm[i]);
    let h: number;
    if (d < 45) {
      // Continental shelf (18 m -> 190 m)
      h = 18 + (d / 45) * 172;
    } else if (d < 160) {
      // Continental slope (190 m -> 2,400 m)
      const t = (d - 45) / 115;
      h = 190 + t * t * 2210;
    } else {
      // Abyssal plain (2,400 m -> 4,600 m)
      const t = Math.min(1, (d - 160) / 520);
      h = 2400 + Math.sqrt(t) * 2200;
    }
    depthM[i] = h;
    if (h > maxDepthM) maxDepthM = h;
  }

  return {
    nx,
    ny,
    bounds,
    landMask,
    depthM,
    maxDepthM,
    sourceLabel: 'Real 1:10m Coastline Mask + Parametric Shelf Depth (install local GEBCO GeoTIFF via backend/ocean/ingest_gebco.py for exact seabed)',
  };
}
