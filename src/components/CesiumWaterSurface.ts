/**
 * Animated CesiumJS Built-In Water Material Layer (Option 1 — minimal, zero custom GLSL).
 * Uses Cesium.Primitive + Cesium.RectangleGeometry + Cesium.EllipsoidSurfaceAppearance
 * with fabric type 'Water' and Cesium's bundled waterNormals.jpg normal map.
 *
 * Zero external npm dependencies. All tuning parameters are exposed below.
 */

// ─── Easy-to-tweak Wave Appearance Constants ──────────────────────────────────
export const WATER_FREQUENCY = 100.0; // Wave density across the rectangle (try 40–400)
export const WATER_ANIMATION_SPEED = 0.015; // Continuous motion speed (try 0.005–0.05)
export const WATER_AMPLITUDE = 10.0; // Light-catching ripple strength (try 2–25)
export const WATER_SPECULAR_INTENSITY = 0.6; // Sunlight glint on wave crests (0.0–1.0)
export const WATER_HEIGHT_M = 1.5; // Slight lift above ellipsoid 0 m to avoid z-fighting (stays below 35–95 m markers)

// Matches backend/ocean/ocean_metadata.py DEFAULT_REGION (Bay of Bengal — Chennai Coastline),
// trimmed on the west edge (80.33°E) so water stays cleanly offshore over sea.
// Change west to 78.5 for the exact unclipped DEFAULT_REGION rectangle if desired.
export const WATER_BOUNDS = {
  west: 80.33,
  south: 10.0,
  east: 85.5,
  north: 16.0,
};

/* eslint-disable @typescript-eslint/no-explicit-any */
export function createCesiumWaterPrimitive(
  Cesium: any,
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
    material: new Cesium.Material({
      fabric: {
        type: 'Water',
        uniforms: {
          baseWaterColor: new Cesium.Color(0.05, 0.28, 0.48, 0.85),
          normalMap: Cesium.buildModuleUrl('Assets/Textures/waterNormals.jpg'),
          frequency: WATER_FREQUENCY,
          animationSpeed: WATER_ANIMATION_SPEED,
          amplitude: WATER_AMPLITUDE,
          specularIntensity: WATER_SPECULAR_INTENSITY,
        },
      },
    }),
  });

  return new Cesium.Primitive({
    geometryInstances: new Cesium.GeometryInstance({
      geometry,
      id: 'waveguard-animated-water-surface',
    }),
    appearance,
    asynchronous: true,
  });
}
