/**
 * Geospatial raster & color-ramp helpers for overlaying real ocean grids
 * (NOAA SST, SMAP Salinity, VIIRS Chlorophyll-a) onto the existing CesiumJS Earth.
 * Missing/cloud-masked cells stay transparent — never filled with fake values.
 */

export interface OceanGridPoint {
  lat: number;
  lon: number;
  value: number | null;
}

export interface OceanBBox {
  lat_min: number;
  lat_max: number;
  lon_min: number;
  lon_max: number;
}

export type RasterLayerKey = 'sst' | 'salinity' | 'chlorophyll';

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * Math.max(0, Math.min(1, t)));
}

function sampleStops(
  val: number,
  stops: Array<[number, [number, number, number]]>
): [number, number, number] {
  if (val <= stops[0][0]) return stops[0][1];
  for (let i = 0; i < stops.length - 1; i++) {
    const [v0, c0] = stops[i];
    const [v1, c1] = stops[i + 1];
    if (val <= v1) {
      const t = (val - v0) / Math.max(1e-6, v1 - v0);
      return [lerp(c0[0], c1[0], t), lerp(c0[1], c1[1], t), lerp(c0[2], c1[2], t)];
    }
  }
  return stops[stops.length - 1][1];
}

export function colorForOceanValue(
  layer: RasterLayerKey,
  value: number
): [number, number, number, number] {
  if (layer === 'sst') {
    const rgb = sampleStops(value, [
      [24, [29, 78, 216]],
      [26, [6, 182, 212]],
      [28, [45, 212, 191]],
      [30, [245, 158, 11]],
      [32, [239, 68, 68]],
    ]);
    return [rgb[0], rgb[1], rgb[2], 205];
  }
  if (layer === 'salinity') {
    const rgb = sampleStops(value, [
      [28, [14, 165, 233]],
      [31, [45, 212, 191]],
      [33, [167, 139, 250]],
      [35, [245, 158, 11]],
    ]);
    return [rgb[0], rgb[1], rgb[2], 200];
  }
  // Chlorophyll-a log-ish scale (mg/m³)
  const lv = Math.log10(Math.max(0.02, value));
  const rgb = sampleStops(lv, [
    [Math.log10(0.05), [30, 58, 138]],
    [Math.log10(0.2), [14, 165, 233]],
    [Math.log10(0.6), [20, 184, 166]],
    [Math.log10(1.8), [132, 204, 22]],
    [Math.log10(5.0), [250, 204, 21]],
  ]);
  return [rgb[0], rgb[1], rgb[2], 210];
}

/**
 * Render an array of real ocean grid observations onto an offscreen canvas aligned
 * precisely to its geographic bounding box for Cesium SingleTileImageryProvider.
 */
export function buildOceanGridCanvas(
  points: OceanGridPoint[],
  bbox: OceanBBox,
  layer: RasterLayerKey
): string | null {
  if (!points.length) return null;
  const uniqueLats = Array.from(new Set(points.map((p) => p.lat))).sort((a, b) => b - a);
  const uniqueLons = Array.from(new Set(points.map((p) => p.lon))).sort((a, b) => a - b);
  if (uniqueLats.length < 2 || uniqueLons.length < 2) return null;

  const w = uniqueLons.length;
  const h = uniqueLats.length;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(w, h);
  const latIdx = new Map(uniqueLats.map((v, i) => [v, i]));
  const lonIdx = new Map(uniqueLons.map((v, i) => [v, i]));

  for (const pt of points) {
    if (pt.value === null || !Number.isFinite(pt.value)) continue;
    const row = latIdx.get(pt.lat);
    const col = lonIdx.get(pt.lon);
    if (row === undefined || col === undefined) continue;
    const off = (row * w + col) * 4;
    const [r, g, b, a] = colorForOceanValue(layer, pt.value);
    img.data[off] = r;
    img.data[off + 1] = g;
    img.data[off + 2] = b;
    img.data[off + 3] = a;
  }

  ctx.putImageData(img, 0, 0);

  // Upscale smoothly into a clean texture aligned to bbox without inventing missing cells
  const out = document.createElement('canvas');
  out.width = 256;
  out.height = 256;
  const octx = out.getContext('2d');
  if (!octx) return canvas.toDataURL('image/png');
  octx.imageSmoothingEnabled = false; // preserve exact grid cell boundaries & cloud masks
  // Verify valid bbox ordering
  if (bbox.lat_max > bbox.lat_min && bbox.lon_max > bbox.lon_min) {
    octx.drawImage(canvas, 0, 0, out.width, out.height);
  }
  return out.toDataURL('image/png');
}
