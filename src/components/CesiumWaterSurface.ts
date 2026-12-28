/**
 * Global Animated CesiumJS Built-In Water Material Layer (Option 1 — minimal, zero custom GLSL).
 * Uses ONE Cesium.Primitive + Cesium.RectangleGeometry covering the entire globe's oceans
 * (-180..180 lon, -85..85 lat) masked to real 1:10m Natural Earth coastlines via the built-in
 * `specularMap` uniform (/ocean/world-water-mask.png — white = ocean, black = land).
 *
 * Each sea-state mode (LIVE / CALM / MOD / ROUGH / EXTREME / SURGE) updates `frequency`,
 * `animationSpeed`, `amplitude`, `specularIntensity`, `fadeFactor`, and subtle map-matched
 * ocean tint IN PLACE so waves remain visibly dramatic from harbor zoom out to ocean/globe
 * scale while blending naturally with the active SAT / DARK / MAP imagery color.
 *
 * Zero external npm dependencies. All tuning parameters are exposed below.
 */

// ─── Easy-to-tweak Global Wave Appearance Constants ───────────────────────────
export const WATER_FREQUENCY = 15500.0; // Default wave density globally (5000 = huge swells, 24000 = fine ripples)
export const WATER_ANIMATION_SPEED = 0.016; // Default continuous motion speed (0.005–0.08)
export const WATER_AMPLITUDE = 6.0; // Default light-catching ripple strength (1.5–30)
export const WATER_SPECULAR_INTENSITY = 0.68; // Default sunlight glint on wave crests (0.0–1.0)
export const WATER_FADE_FACTOR = 0.25; // Lower = waves stay crisp & visible from higher altitude
export const WATER_HEIGHT_M = 1.5; // Lift above ellipsoid 0 m to avoid z-fighting (below 35–95 m markers)

// 4096×2048 equirectangular ocean mask rasterized from Natural Earth 1:10m land polygons
// (255 = ocean water, 0 = land/continents/islands; Caspian Sea included as water).
export const WATER_SPECULAR_MAP_URL = '/ocean/world-water-mask.png';

export const WATER_PRIMITIVE_ID = 'waveguard-global-animated-water';

// Full global coverage (clamped at ±85° lat to match world-water-mask.png & avoid polar distortion)
export const WATER_BOUNDS = {
  west: -180.0,
  south: -85.0,
  east: 180.0,
  north: 85.0,
};

export type WaterLayerTheme = 'satellite' | 'dark' | 'streets';
export type WaterSimMode = 'live' | 'calm' | 'moderate' | 'rough' | 'extreme' | 'surge';

export interface WaterModeParams {
  label: string;
  frequency: number;
  animationSpeed: number;
  amplitude: number;
  specularIntensity: number;
  fadeFactor: number;
  /** RGB tint + alpha matched to Esri satellite ocean color (low alpha = gels with map) */
  satColor: [number, number, number, number];
}

// Subtle translucent tints matched to each base imagery provider's natural ocean color
// so the globe's own ocean hues & GEBCO seafloor bathymetry show right through without seams.
export const WATER_COLOR_RGBA: Record<WaterLayerTheme, [number, number, number, number]> = {
  satellite: [0.03, 0.15, 0.25, 0.16], // Esri World Imagery deep navy-teal ocean
  dark: [0.03, 0.06, 0.11, 0.18], // CARTO Dark Matter abyssal slate
  streets: [0.44, 0.66, 0.80, 0.16], // OpenStreetMap cartographic water blue
};

// Wide, physically distinct sea-state profiles driving the ENTIRE global ocean surface.
// Lower `fadeFactor` keeps waves visibly alive at regional / ocean / globe altitudes.
export const WATER_SIM_PROFILES: Record<Exclude<WaterSimMode, 'live'>, WaterModeParams> = {
  calm: {
    label: 'CALM',
    frequency: 24000.0,
    animationSpeed: 0.005,
    amplitude: 1.8,
    specularIntensity: 0.38,
    fadeFactor: 0.55,
    satColor: [0.03, 0.16, 0.26, 0.14], // Glassy serene map-matched water
  },
  moderate: {
    label: 'MOD',
    frequency: 15500.0,
    animationSpeed: 0.016,
    amplitude: 5.5,
    specularIntensity: 0.68,
    fadeFactor: 0.28,
    satColor: [0.03, 0.16, 0.28, 0.20], // Crisp rolling swells
  },
  rough: {
    label: 'ROUGH',
    frequency: 10500.0,
    animationSpeed: 0.030,
    amplitude: 11.5,
    specularIntensity: 0.88,
    fadeFactor: 0.18,
    satColor: [0.03, 0.15, 0.27, 0.27], // Choppy white-crested seas
  },
  extreme: {
    label: 'EXTREME',
    frequency: 7500.0,
    animationSpeed: 0.048,
    amplitude: 19.0,
    specularIntensity: 1.0,
    fadeFactor: 0.13,
    satColor: [0.04, 0.13, 0.24, 0.34], // Towering tempest swells
  },
  surge: {
    label: 'SURGE',
    frequency: 5200.0,
    animationSpeed: 0.068,
    amplitude: 27.0,
    specularIntensity: 1.0,
    fadeFactor: 0.10,
    satColor: [0.05, 0.12, 0.22, 0.40], // Roaring cyclone storm surge
  },
};

export interface ComputedWaterUniforms {
  frequency: number;
  animationSpeed: number;
  amplitude: number;
  specularIntensity: number;
  fadeFactor: number;
  rgba: [number, number, number, number];
}

/** Resolve active Cesium Water uniforms for any mode + intensity multiplier (0.4×–2.0×). */
export function resolveWaterUniforms(
  mode: WaterSimMode,
  theme: WaterLayerTheme,
  liveHs?: number | null,
  liveTp?: number | null,
  intensity = 1.0
): ComputedWaterUniforms {
  const k = Math.max(0.4, Math.min(2.0, Number.isFinite(intensity) ? intensity : 1.0));
  const base = WATER_COLOR_RGBA[theme] ?? WATER_COLOR_RGBA.satellite;

  let freq: number;
  let speed: number;
  let amp: number;
  let spec: number;
  let fade: number;
  let rgba: [number, number, number, number];

  if (mode === 'live') {
    const hs = Math.max(0.2, Math.min(8.0, liveHs ?? 0.62));
    const tp = Math.max(3.5, Math.min(18.0, liveTp ?? 7.0));
    freq = Math.round(Math.max(6500, Math.min(23000, 22000 - (tp - 4) * 1100)));
    speed = 0.007 + hs * 0.008;
    amp = 2.6 + hs * 2.8;
    spec = 0.52 + hs * 0.10;
    fade = Math.max(0.14, Math.min(0.40, 0.36 - hs * 0.04));
    const alpha = Math.min(0.32, base[3] + Math.max(0, hs - 0.5) * 0.03);
    rgba = [base[0], base[1], base[2], alpha];
  } else {
    const p = WATER_SIM_PROFILES[mode];
    freq = p.frequency;
    speed = p.animationSpeed;
    amp = p.amplitude;
    spec = p.specularIntensity;
    fade = p.fadeFactor;
    rgba =
      theme === 'satellite'
        ? p.satColor
        : [base[0], base[1], base[2], Math.min(0.42, base[3] + (p.satColor[3] - 0.18))];
  }

  return {
    frequency: freq,
    animationSpeed: Number(Math.min(0.095, speed * k).toFixed(4)),
    amplitude: Number(Math.min(36.0, amp * k).toFixed(2)),
    specularIntensity: Number(Math.min(1.0, spec * (0.75 + k * 0.25)).toFixed(2)),
    fadeFactor: Number(Math.max(0.07, fade / (0.65 + k * 0.35)).toFixed(3)),
    rgba,
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Remove any leftover water primitives (e.g. from Vite HMR or older RectangleGeometry builds). */
export function pruneGhostWaterPrimitives(viewer: any): void {
  const prims = viewer?.scene?.primitives;
  if (!prims || typeof prims.length !== 'number') return;
  for (let i = prims.length - 1; i >= 0; i--) {
    const p = prims.get(i);
    const id =
      p?.geometryInstances?.id ??
      (Array.isArray(p?.geometryInstances) ? p.geometryInstances[0]?.id : undefined);
    if (typeof id === 'string' && id.startsWith('waveguard-') && id.includes('water')) {
      prims.remove(p);
    }
  }
}

export function createCesiumWaterPrimitive(
  Cesium: any,
  theme: WaterLayerTheme = 'satellite',
  bounds: typeof WATER_BOUNDS = WATER_BOUNDS
): any {
  const rectangle = Cesium.Rectangle.fromDegrees(
    bounds.west,
    bounds.south,
    bounds.east,
    bounds.north
  );

  const geometry = new Cesium.RectangleGeometry({
    rectangle,
    height: WATER_HEIGHT_M,
    vertexFormat: Cesium.EllipsoidSurfaceAppearance.VERTEX_FORMAT,
  });

  const [r, g, b, a] = WATER_COLOR_RGBA[theme] ?? WATER_COLOR_RGBA.satellite;

  const appearance = new Cesium.EllipsoidSurfaceAppearance({
    aboveGround: true,
    translucent: true,
    material: new Cesium.Material({
      fabric: {
        type: 'Water',
        uniforms: {
          baseWaterColor: new Cesium.Color(r, g, b, a),
          blendColor: new Cesium.Color(0.0, 0.0, 0.0, 0.0),
          specularMap: WATER_SPECULAR_MAP_URL,
          normalMap: Cesium.buildModuleUrl('Assets/Textures/waterNormals.jpg'),
          frequency: WATER_FREQUENCY,
          animationSpeed: WATER_ANIMATION_SPEED,
          amplitude: WATER_AMPLITUDE,
          specularIntensity: WATER_SPECULAR_INTENSITY,
          fadeFactor: WATER_FADE_FACTOR,
        },
      },
    }),
  });

  return new Cesium.Primitive({
    geometryInstances: new Cesium.GeometryInstance({
      geometry,
      id: WATER_PRIMITIVE_ID,
    }),
    appearance,
    asynchronous: true,
  });
}

let cachedRadialMaskUrl: string | null = null;
function getSoftRadialWaterMask(): string {
  if (cachedRadialMaskUrl) return cachedRadialMaskUrl;
  if (typeof document === 'undefined') return '';
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.49);
    g.addColorStop(0.0, 'rgb(255,255,255)');
    g.addColorStop(0.55, 'rgb(215,215,215)');
    g.addColorStop(0.82, 'rgb(75,75,75)');
    g.addColorStop(1.0, 'rgb(0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  cachedRadialMaskUrl = c.toDataURL('image/png');
  return cachedRadialMaskUrl;
}

/**
 * Local radial-feathered animated Cesium Water surface patch for narrow fjords/lakes/dams
 * where the 1:10m global land mask clips water below ~9.7 km resolution. Uses a soft radial
 * `specularMap` gradient so ZERO rectangular box edges ever appear on the map.
 */
export function createLocalTsunamiWaterPrimitive(
  Cesium: any,
  opts: {
    lat: number;
    lon: number;
    halfSpanDeg: number;
    rgba: [number, number, number, number];
    simScale: number;
    speedFactor: number;
  }
): any {
  const rect = Cesium.Rectangle.fromDegrees(
    opts.lon - opts.halfSpanDeg * 1.35,
    opts.lat - opts.halfSpanDeg,
    opts.lon + opts.halfSpanDeg * 1.35,
    opts.lat + opts.halfSpanDeg
  );

  const geometry = new Cesium.RectangleGeometry({
    rectangle: rect,
    height: 2.5,
    vertexFormat: Cesium.EllipsoidSurfaceAppearance.VERTEX_FORMAT,
  });

  const [r, g, b, a] = opts.rgba;
  const radialMask = getSoftRadialWaterMask();
  const appearance = new Cesium.EllipsoidSurfaceAppearance({
    aboveGround: true,
    translucent: true,
    material: new Cesium.Material({
      fabric: {
        type: 'Water',
        uniforms: {
          baseWaterColor: new Cesium.Color(r, g, b, Math.min(0.46, a * 0.92)),
          blendColor: new Cesium.Color(0.0, 0.0, 0.0, 0.0),
          ...(radialMask ? { specularMap: radialMask } : {}),
          normalMap: Cesium.buildModuleUrl('Assets/Textures/waterNormals.jpg'),
          frequency: Math.max(55, Math.round(190 / Math.max(0.8, opts.simScale * 0.7))),
          animationSpeed: Number(Math.min(0.085, 0.032 * opts.speedFactor * Math.max(1.0, opts.simScale * 0.85)).toFixed(4)),
          amplitude: Number(Math.min(26.0, 10.5 * opts.simScale).toFixed(2)),
          specularIntensity: 0.92,
          fadeFactor: 0.14,
        },
      },
    }),
  });

  return new Cesium.Primitive({
    geometryInstances: new Cesium.GeometryInstance({
      geometry,
      id: 'waveguard-local-tsunami-water',
    }),
    appearance,
    asynchronous: true,
  });
}

/** Apply active OCEAN MODE, theme, intensity, and PLAY/PAUSE state live across the global ocean. */
export function updateCesiumWaterSimulation(
  Cesium: any,
  primitive: any,
  mode: WaterSimMode,
  theme: WaterLayerTheme,
  playing: boolean,
  visible: boolean,
  liveHs?: number | null,
  liveTp?: number | null,
  intensity = 1.0
): ComputedWaterUniforms {
  const u = resolveWaterUniforms(mode, theme, liveHs, liveTp, intensity);
  if (primitive) {
    primitive.show = visible;
    const uniforms = primitive.appearance?.material?.uniforms;
    if (uniforms && Cesium) {
      uniforms.frequency = u.frequency;
      uniforms.animationSpeed = playing ? u.animationSpeed : 0.0;
      uniforms.amplitude = u.amplitude;
      uniforms.specularIntensity = u.specularIntensity;
      uniforms.fadeFactor = u.fadeFactor;
      uniforms.baseWaterColor = new Cesium.Color(u.rgba[0], u.rgba[1], u.rgba[2], u.rgba[3]);
    }
  }
  return u;
}
