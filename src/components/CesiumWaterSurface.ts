/**
 * Global Animated CesiumJS Built-In Water Material Layer (Option 1 — minimal, zero custom GLSL).
 * Uses ONE Cesium.Primitive + Cesium.RectangleGeometry covering the entire globe's oceans
 * (-180..180 lon, -85..85 lat) masked to real 1:10m Natural Earth coastlines via the built-in
 * `specularMap` uniform (/ocean/world-water-mask.png — white = ocean, black = land).
 *
 * All WAVE SIM modes (LIVE / CALM / MOD / ROUGH / EXTREME / SURGE) drive the global ocean
 * material uniforms in place with zero rebuild or flicker.
 *
 * Zero external npm dependencies. All tuning parameters are exposed below.
 */

// ─── Easy-to-tweak Global Wave Appearance Constants ───────────────────────────
export const WATER_FREQUENCY = 18000.0; // Default wave density globally (try 8000–30000; higher = finer ripples)
export const WATER_ANIMATION_SPEED = 0.012; // Default continuous motion speed (try 0.005–0.05)
export const WATER_AMPLITUDE = 4.5; // Default light-catching ripple strength (try 2–20)
export const WATER_SPECULAR_INTENSITY = 0.65; // Default sunlight glint on wave crests (0.0–1.0)
export const WATER_FADE_FACTOR = 1.0; // Smoothly fades ripples at orbital altitude to prevent shimmer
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
  frequency: number;
  animationSpeed: number;
  amplitude: number;
  specularIntensity: number;
  /** RGB tint + alpha overlay multiplier applied over the active globe theme color */
  satColor: [number, number, number, number];
}

// Subtle translucent tints matched to each base imagery provider's natural ocean color
// so the globe's own ocean hues & coastal bathymetry show right through without harsh seams.
export const WATER_COLOR_RGBA: Record<WaterLayerTheme, [number, number, number, number]> = {
  satellite: [0.03, 0.14, 0.24, 0.22], // Esri World Imagery deep navy ocean
  dark: [0.03, 0.07, 0.12, 0.24], // CARTO Dark Matter abyssal slate-blue
  streets: [0.45, 0.66, 0.80, 0.22], // OpenStreetMap cartographic water blue
};

// Tuned sea-state profiles driving the entire global ocean surface in real time.
export const WATER_SIM_PROFILES: Record<Exclude<WaterSimMode, 'live'>, WaterModeParams> = {
  calm: {
    frequency: 22000.0,
    animationSpeed: 0.006,
    amplitude: 2.6,
    specularIntensity: 0.50,
    satColor: [0.03, 0.15, 0.25, 0.18],
  },
  moderate: {
    frequency: 16500.0,
    animationSpeed: 0.015,
    amplitude: 5.5,
    specularIntensity: 0.70,
    satColor: [0.03, 0.16, 0.28, 0.24],
  },
  rough: {
    frequency: 13500.0,
    animationSpeed: 0.024,
    amplitude: 8.5,
    specularIntensity: 0.85,
    satColor: [0.03, 0.14, 0.26, 0.30],
  },
  extreme: {
    frequency: 11000.0,
    animationSpeed: 0.036,
    amplitude: 12.5,
    specularIntensity: 0.95,
    satColor: [0.04, 0.12, 0.23, 0.38],
  },
  surge: {
    frequency: 9000.0,
    animationSpeed: 0.048,
    amplitude: 16.0,
    specularIntensity: 1.0,
    satColor: [0.05, 0.11, 0.21, 0.44],
  },
};

export interface ComputedWaterUniforms {
  frequency: number;
  animationSpeed: number;
  amplitude: number;
  specularIntensity: number;
  rgba: [number, number, number, number];
}

/** Resolve active Cesium Water uniforms for any mode (LIVE uses Open-Meteo Hs / Tp). */
export function resolveWaterUniforms(
  mode: WaterSimMode,
  theme: WaterLayerTheme,
  liveHs?: number | null,
  liveTp?: number | null
): ComputedWaterUniforms {
  const base = WATER_COLOR_RGBA[theme] ?? WATER_COLOR_RGBA.satellite;

  if (mode === 'live') {
    const hs = Math.max(0.2, Math.min(8.0, liveHs ?? 0.62));
    const tp = Math.max(3.5, Math.min(18.0, liveTp ?? 7.0));
    const freq = Math.round(Math.max(10500, Math.min(22000, 22500 - (tp - 4) * 900)));
    const speed = Number(Math.max(0.007, Math.min(0.042, 0.008 + hs * 0.0065)).toFixed(4));
    const amp = Number(Math.max(2.8, Math.min(14.5, 2.4 + hs * 2.1)).toFixed(2));
    const spec = Number(Math.max(0.55, Math.min(0.95, 0.56 + hs * 0.09)).toFixed(2));
    const alpha = Math.min(0.36, base[3] + Math.max(0, hs - 0.6) * 0.03);
    return {
      frequency: freq,
      animationSpeed: speed,
      amplitude: amp,
      specularIntensity: spec,
      rgba: [base[0], base[1], base[2], alpha],
    };
  }

  const p = WATER_SIM_PROFILES[mode];
  const rgba: [number, number, number, number] =
    theme === 'satellite'
      ? p.satColor
      : [base[0], base[1], base[2], Math.min(0.46, base[3] + (p.satColor[3] - 0.22))];

  return {
    frequency: p.frequency,
    animationSpeed: p.animationSpeed,
    amplitude: p.amplitude,
    specularIntensity: p.specularIntensity,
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
    const id = p?.geometryInstances?.id ?? (Array.isArray(p?.geometryInstances) ? p.geometryInstances[0]?.id : undefined);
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

/** Update the global water tint smoothly when switching SAT / DARK / MAP base imagery. */
export function updateCesiumWaterTheme(
  Cesium: any,
  primitive: any,
  theme: WaterLayerTheme
): void {
  const uniforms = primitive?.appearance?.material?.uniforms;
  if (!uniforms || !Cesium) return;
  const [r, g, b, a] = WATER_COLOR_RGBA[theme] ?? WATER_COLOR_RGBA.satellite;
  uniforms.baseWaterColor = new Cesium.Color(r, g, b, a);
}

/** Apply active WAVE SIM mode, theme, and PLAY/PAUSE state live across the global ocean. */
export function updateCesiumWaterSimulation(
  Cesium: any,
  primitive: any,
  mode: WaterSimMode,
  theme: WaterLayerTheme,
  playing: boolean,
  visible: boolean,
  liveHs?: number | null,
  liveTp?: number | null
): ComputedWaterUniforms {
  const u = resolveWaterUniforms(mode, theme, liveHs, liveTp);
  if (primitive) {
    primitive.show = visible;
    const uniforms = primitive.appearance?.material?.uniforms;
    if (uniforms && Cesium) {
      uniforms.frequency = u.frequency;
      uniforms.animationSpeed = playing ? u.animationSpeed : 0.0;
      uniforms.amplitude = u.amplitude;
      uniforms.specularIntensity = u.specularIntensity;
      uniforms.baseWaterColor = new Cesium.Color(u.rgba[0], u.rgba[1], u.rgba[2], u.rgba[3]);
    }
  }
  return u;
}
