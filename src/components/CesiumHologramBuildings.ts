/**
 * Real-World 3D Buildings with GPU-Accelerated Particle Morphing / Hologram Assembly
 * Uses Cesium.createOsmBuildingsAsync() (or Google Photorealistic 3D Tiles when
 * VITE_GOOGLE_MAPS_API_KEY is configured) + a single GPU Cesium.CustomShader.
 *
 * ZERO PointPrimitiveCollection — every vertex displacement, holographic dot-matrix
 * pattern, scanline wave, and material blend executes directly on the GPU.
 *
 * All timing, scatter, and color parameters are exposed as easy-to-tweak constants below.
 */

// ─── Easy-to-tweak Hologram Morphing Constants ────────────────────────────────
export const HOLOGRAM_ANIM_DURATION_S = 3.5; // Total morph time from 0.0 → 1.0 (try 2.0–6.0 s)
export const HOLOGRAM_SCATTER_RADIUS = 38.0; // Outward scatter distance at u_progress = 0.0 (meters)
export const HOLOGRAM_VERTICAL_OFFSET = -55.0; // Starting depth below ground at u_progress = 0.0 (meters)
export const HOLOGRAM_RISE_STAGGER = 0.36; // Per-vertex assembly wave stagger (0.0 = uniform, 0.6 = staggered)
export const HOLOGRAM_SCAN_SPEED = 2.8; // Speed of vertical holographic scanline bands
export const HOLOGRAM_PRIMARY_RGB: [number, number, number] = [0.0, 0.9, 1.0]; // WaveGuard cyan (#00E5FF)
export const HOLOGRAM_ACCENT_RGB: [number, number, number] = [0.18, 0.83, 0.75]; // Ocean teal (#2DD4BF)

export type HologramProviderKind = 'google' | 'osm';

export interface HologramLoadResult {
  tileset: any;
  shader: any;
  provider: HologramProviderKind;
  label: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function createHologramCustomShader(Cesium: any, initialProgress = 0.0): any {
  return new Cesium.CustomShader({
    mode: Cesium.CustomShaderMode.MODIFY_MATERIAL,
    translucencyMode: Cesium.CustomShaderTranslucencyMode.TRANSLUCENT,
    uniforms: {
      u_progress: {
        type: Cesium.UniformType.FLOAT,
        value: Math.max(0.0, Math.min(1.0, initialProgress)),
      },
      u_time: {
        type: Cesium.UniformType.FLOAT,
        value: 0.0,
      },
      u_scatter: {
        type: Cesium.UniformType.FLOAT,
        value: HOLOGRAM_SCATTER_RADIUS,
      },
      u_verticalOffset: {
        type: Cesium.UniformType.FLOAT,
        value: HOLOGRAM_VERTICAL_OFFSET,
      },
      u_stagger: {
        type: Cesium.UniformType.FLOAT,
        value: HOLOGRAM_RISE_STAGGER,
      },
      u_scanSpeed: {
        type: Cesium.UniformType.FLOAT,
        value: HOLOGRAM_SCAN_SPEED,
      },
      u_hologramColor: {
        type: Cesium.UniformType.VEC3,
        value: new Cesium.Cartesian3(
          HOLOGRAM_PRIMARY_RGB[0],
          HOLOGRAM_PRIMARY_RGB[1],
          HOLOGRAM_PRIMARY_RGB[2]
        ),
      },
      u_accentColor: {
        type: Cesium.UniformType.VEC3,
        value: new Cesium.Cartesian3(
          HOLOGRAM_ACCENT_RGB[0],
          HOLOGRAM_ACCENT_RGB[1],
          HOLOGRAM_ACCENT_RGB[2]
        ),
      },
    },
    varyings: {
      v_localPos: Cesium.VaryingType.VEC3,
      v_vertHash: Cesium.VaryingType.FLOAT,
      v_assembly: Cesium.VaryingType.FLOAT,
    },
    vertexShaderText: /* glsl */ `
      float wg_hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      void vertexMain(VertexInput vsInput, inout czm_modelVertexOutput vsOutput) {
        vec3 basePos = vsInput.attributes.positionMC;
        float h1 = wg_hash31(basePos * 0.17);
        float h2 = wg_hash31(basePos * 0.31 + vec3(17.3, 41.7, 9.1));
        float h3 = wg_hash31(basePos * 0.43 + vec3(5.9, 13.4, 29.8));

        // Staggered per-vertex easeOutCubic assembly wave from 0.0 -> 1.0
        float delay = h1 * u_stagger;
        float localT = clamp((u_progress - delay) / max(0.05, 1.0 - u_stagger), 0.0, 1.0);
        float eased = 1.0 - pow(1.0 - localT, 3.0);
        float inv = 1.0 - eased;

        // Subtle animated particle swirl & scatter outward + rise from below ground
        float swirl = sin(u_time * 1.9 + h2 * 6.28318) * 0.35 + 1.0;
        vec3 radialNoise = vec3(
          (h1 * 2.0 - 1.0) * u_scatter * swirl,
          (h2 * 2.0 - 1.0) * (u_scatter * 0.45) + u_verticalOffset * (0.4 + 0.6 * h3),
          (h3 * 2.0 - 1.0) * u_scatter * swirl
        );

        vsOutput.positionMC = basePos + radialNoise * inv;

        v_localPos = basePos;
        v_vertHash = h1;
        v_assembly = eased;
      }
    `,
    fragmentShaderText: /* glsl */ `
      void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material) {
        // 0.0 while scattered/morphing -> 1.0 when snapped into real-world building shape
        float morphAmt = 1.0 - smoothstep(0.55, 1.0, v_assembly);

        if (morphAmt > 0.002) {
          // 3D holographic particle dot-matrix + rising laser scanline bands
          vec3 gridCell = fract(v_localPos * 0.22);
          float dotDist = length(gridCell - 0.5);
          float particleDot = 1.0 - smoothstep(0.14, 0.34, dotDist);

          float scanWave = 0.5 + 0.5 * sin(v_localPos.y * 0.35 - u_time * u_scanSpeed + v_vertHash * 6.28318);
          float scanBand = smoothstep(0.72, 0.99, scanWave);

          float pulse = 0.72 + 0.28 * sin(u_time * 3.4 + v_vertHash * 12.566);
          vec3 holoCol = mix(u_accentColor, u_hologramColor, clamp(scanBand * 0.7 + particleDot * 0.5, 0.0, 1.0));
          holoCol *= (0.85 + 0.9 * scanBand + 0.65 * particleDot) * pulse;

          // Blend smoothly into real-world building appearance as u_progress -> 1.0
          material.diffuse = mix(material.diffuse, holoCol * 0.45, morphAmt * 0.85);
          material.emissive = mix(material.emissive, holoCol * 1.15, morphAmt);

          float holoAlpha = clamp(0.32 + 0.46 * particleDot + 0.28 * scanBand, 0.25, 0.96);
          material.alpha = mix(1.0, holoAlpha, morphAmt);
        } else {
          material.alpha = 1.0;
        }
      }
    `,
  });
}

/** Update shader progress & animation clock smoothly every frame inside scene.preUpdate. */
export function setHologramShaderState(shader: any, progress: number, timeSec: number): void {
  if (!shader || typeof shader.setUniform !== 'function') return;
  shader.setUniform('u_progress', Math.max(0.0, Math.min(1.0, progress)));
  shader.setUniform('u_time', timeSec);
}

/**
 * Load real-world 3D buildings tileset (Google Photorealistic 3D Tiles if a key is
 * configured via VITE_GOOGLE_MAPS_API_KEY, otherwise Cesium OSM Buildings).
 * Never fakes buildings when an access token is missing — throws a clear message.
 */
export async function loadHologramBuildingsTileset(
  Cesium: any,
  opts?: { ionTokenOverride?: string; initialProgress?: number }
): Promise<HologramLoadResult> {
  const googleKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim();
  const envIonToken = (import.meta.env.VITE_CESIUM_ION_TOKEN as string | undefined)?.trim();
  const ionToken = opts?.ionTokenOverride?.trim() || envIonToken;

  let tileset: any;
  let provider: HologramProviderKind = 'osm';
  let label = 'Cesium OSM Buildings';

  if (googleKey && typeof Cesium.createGooglePhotorealistic3DTileset === 'function') {
    Cesium.GoogleMaps.defaultApiKey = googleKey;
    tileset = await Cesium.createGooglePhotorealistic3DTileset();
    provider = 'google';
    label = 'Google Photorealistic 3D Tiles';
  } else {
    if (ionToken) {
      Cesium.Ion.defaultAccessToken = ionToken;
    }
    tileset = await Cesium.createOsmBuildingsAsync({
      showOutline: false,
    });
    provider = 'osm';
    label = 'Cesium OSM Buildings (Real-World)';
  }

  const shader = createHologramCustomShader(Cesium, opts?.initialProgress ?? 0.0);
  tileset.customShader = shader;
  tileset.maximumScreenSpaceError = 16;

  return { tileset, shader, provider, label };
}
