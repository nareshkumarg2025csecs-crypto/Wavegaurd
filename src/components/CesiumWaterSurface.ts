/**
 * Global Animated CesiumJS Built-In Water Material Layer (Option 1 — minimal, zero custom GLSL).
 * Uses ONE Cesium.Primitive + Cesium.RectangleGeometry covering the entire globe's oceans
 * (-180..180 lon, -85..85 lat) masked to real 1:10m Natural Earth coastlines via the built-in
 * `specularMap` uniform (/ocean/world-water-mask.png — white = ocean, black = land).
 *
 * Because baseWaterColor uses a low translucent alpha matched to the active globe imagery
 * (SAT / DARK / MAP), the exact natural globe ocean color shines right through while animated
 * normal-mapped ripples & sunlight reflections move continuously across every ocean on Earth.
 *
 * Zero external npm dependencies. All tuning parameters are exposed below.
 */

// ─── Easy-to-tweak Global Wave Appearance Constants ───────────────────────────
export const WATER_FREQUENCY = 18000.0; // Wave density globally (try 8000–30000; higher = finer ripples)
export const WATER_ANIMATION_SPEED = 0.012; // Continuous motion speed (try 0.005–0.04)
export const WATER_AMPLITUDE = 4.5; // Light-catching ripple strength (try 2–12)
export const WATER_SPECULAR_INTENSITY = 0.65; // Sunlight glint on wave crests (0.0–1.0)
export const WATER_FADE_FACTOR = 1.0; // Smoothly fades ripples at orbital altitude to prevent shimmer
export const WATER_HEIGHT_M = 1.5; // Lift above ellipsoid 0 m to avoid z-fighting (below 35–95 m markers)

// 4096×2048 equirectangular ocean mask rasterized from Natural Earth 1:10m land polygons
// (255 = ocean water, 0 = land/continents/islands; Caspian Sea included as water).
export const WATER_SPECULAR_MAP_URL = '/ocean/world-water-mask.png';

// Full global coverage (clamped at ±85° lat to match world-water-mask.png & avoid polar distortion)
export const WATER_BOUNDS = {
  west: -180.0,
  south: -85.0,
  east: 180.0,
  north: 85.0,
};

export type WaterLayerTheme = 'satellite' | 'dark' | 'streets';

// Subtle translucent tints matched to each base imagery provider's natural ocean color
// so the globe's own ocean hues & coastal bathymetry show right through without harsh seams.
export const WATER_COLOR_RGBA: Record<WaterLayerTheme, [number, number, number, number]> = {
  satellite: [0.03, 0.14, 0.24, 0.22], // Esri World Imagery deep navy ocean
  dark: [0.03, 0.07, 0.12, 0.24], // CARTO Dark Matter abyssal slate-blue
  streets: [0.45, 0.66, 0.80, 0.22], // OpenStreetMap cartographic water blue
};

/* eslint-disable @typescript-eslint/no-explicit-any */
function makeWaterColor(Cesium: any, theme: WaterLayerTheme): any {
  const [r, g, b, a] = WATER_COLOR_RGBA[theme] ?? WATER_COLOR_RGBA.satellite;
  return new Cesium.Color(r, g, b, a);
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

  const appearance = new Cesium.EllipsoidSurfaceAppearance({
    aboveGround: true,
    translucent: true,
    material: new Cesium.Material({
      fabric: {
        type: 'Water',
        uniforms: {
          baseWaterColor: makeWaterColor(Cesium, theme),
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
      id: 'waveguard-global-animated-water',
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
  uniforms.baseWaterColor = makeWaterColor(Cesium, theme);
}
