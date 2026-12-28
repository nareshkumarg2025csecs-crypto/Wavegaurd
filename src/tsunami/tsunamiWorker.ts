/// <reference lib="webworker" />
/**
 * 2D Linearized / Shoaling-Aware Shallow-Water Equations (SWE) Web Worker
 * Staggered Arakawa C-grid:
 *   η[iy, ix]  — free-surface elevation at cell center (m)
 *   u[iy, ix]  — depth-averaged zonal velocity on east edge (m/s)
 *   v[iy, ix]  — depth-averaged meridional velocity on south edge (m/s)
 *
 * Physics:
 *   ∂η/∂t = -(∂(Hu)/∂x + ∂(Hv)/∂y)
 *   ∂u/∂t = -g ∂η/∂x - γ u
 *   ∂v/∂t = -g ∂η/∂y - γ v
 *
 * Stability:
 *   Explicit forward-backward symplectic update with automatic CFL timestep:
 *     Δt = 0.42 * min(Δx_min, Δy) / sqrt(2 * g * H_max)
 *
 * Boundaries:
 *   - Real 1:10m coastlines: reflective wall (velocity forced to 0 at land interfaces)
 *   - Open-ocean domain edges: absorbing sponge layer to avoid box reflection artifacts
 */

import { computeOkadaInitialSurface } from './okadaSource';
import type {
  DomainBounds,
  EarthquakeSourceParams,
  PortEtaEntry,
  TsunamiMetrics,
} from './tsunamiModels';
import { haversineKm } from './tsunamiModels';

const GRAVITY = 9.80665;
const SPONGE_CELLS = 9;
const ARRIVAL_THRESHOLD_M = 0.03;

interface InitMsg {
  type: 'init';
  nx: number;
  ny: number;
  bounds: DomainBounds;
  landMask: Uint8Array;
  depthM: Float32Array;
  maxDepthM: number;
  bathymetrySource: string;
  source: EarthquakeSourceParams;
  ports: Array<{ id: string; code: string; name: string; lat: number; lon: number }>;
}

interface ControlMsg {
  type: 'start' | 'pause' | 'reset' | 'dispose';
  speedMultiplier?: number;
}

type WorkerInMsg = InitMsg | ControlMsg;

interface State {
  initialized: boolean;
  running: boolean;
  nx: number;
  ny: number;
  bounds: DomainBounds;
  landMask: Uint8Array;
  depthM: Float32Array;
  maxDepthM: number;
  bathymetrySource: string;
  source: EarthquakeSourceParams;
  eta: Float32Array;
  eta0: Float32Array;
  u: Float32Array;
  v: Float32Array;
  dxRow: Float32Array;
  dy: number;
  sponge: Float32Array;
  dt: number;
  simTimeS: number;
  durationS: number;
  speedMult: number;
  derivedMw: number;
  seismicMomentNm: number;
  ports: Array<{
    meta: PortEtaEntry;
    ix: number;
    iy: number;
  }>;
  timerId: number | null;
}

const s: State = {
  initialized: false,
  running: false,
  nx: 0,
  ny: 0,
  bounds: { lonMin: 55, lonMax: 108, latMin: -20, latMax: 25 },
  landMask: new Uint8Array(0),
  depthM: new Float32Array(0),
  maxDepthM: 4000,
  bathymetrySource: '',
  source: {
    lat: 3.295,
    lon: 95.982,
    magnitudeMw: 9.1,
    depthKm: 30,
    faultLengthKm: 1100,
    faultWidthKm: 150,
    slipM: 14,
    strikeDeg: 329,
    dipDeg: 10,
    rakeDeg: 90,
    durationHours: 4,
  },
  eta: new Float32Array(0),
  eta0: new Float32Array(0),
  u: new Float32Array(0),
  v: new Float32Array(0),
  dxRow: new Float32Array(0),
  dy: 1000,
  sponge: new Float32Array(0),
  dt: 1.0,
  simTimeS: 0,
  durationS: 14400,
  speedMult: 8,
  derivedMw: 9.1,
  seismicMomentNm: 0,
  ports: [],
  timerId: null,
};

function stopTimer() {
  if (s.timerId !== null) {
    self.clearInterval(s.timerId);
    s.timerId = null;
  }
}

function buildSpongeAndMetrics(nx: number, ny: number, bounds: DomainBounds) {
  s.dy = ((bounds.latMax - bounds.latMin) / ny) * 111320.0;
  s.dxRow = new Float32Array(ny);
  let minDx = Infinity;
  for (let iy = 0; iy < ny; iy++) {
    const lat = bounds.latMax - ((iy + 0.5) / ny) * (bounds.latMax - bounds.latMin);
    const dx = ((bounds.lonMax - bounds.lonMin) / nx) * 111320.0 * Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    s.dxRow[iy] = dx;
    if (dx < minDx) minDx = dx;
  }

  // CFL stability timestep (0.42 safety factor for 2D leapfrog SWE)
  const cMax = Math.sqrt(GRAVITY * Math.max(50, s.maxDepthM));
  s.dt = Math.max(0.5, Math.min(20.0, (0.42 * Math.min(minDx, s.dy)) / (cMax * Math.SQRT2)));

  // Smooth absorbing sponge factor along all 4 open edges
  s.sponge = new Float32Array(nx * ny);
  for (let iy = 0; iy < ny; iy++) {
    const dyEdge = Math.min(iy, ny - 1 - iy);
    for (let ix = 0; ix < nx; ix++) {
      const dxEdge = Math.min(ix, nx - 1 - ix);
      const dEdge = Math.min(dxEdge, dyEdge);
      if (dEdge < SPONGE_CELLS) {
        const f = dEdge / SPONGE_CELLS;
        s.sponge[iy * nx + ix] = 0.88 + 0.12 * Math.sin(f * Math.PI * 0.5);
      } else {
        s.sponge[iy * nx + ix] = 1.0;
      }
    }
  }
}

/** Find nearest ocean cell within 2 cells of a coastal port so ETA reads actual nearshore water. */
function mapPortToOceanCell(lat: number, lon: number): { ix: number; iy: number; depthM: number } | null {
  const { bounds, nx, ny, landMask, depthM } = s;
  if (lat < bounds.latMin || lat > bounds.latMax || lon < bounds.lonMin || lon > bounds.lonMax) {
    return null;
  }
  const ix0 = Math.max(0, Math.min(nx - 1, Math.floor(((lon - bounds.lonMin) / (bounds.lonMax - bounds.lonMin)) * nx)));
  const iy0 = Math.max(0, Math.min(ny - 1, Math.floor(((bounds.latMax - lat) / (bounds.latMax - bounds.latMin)) * ny)));

  let bestIdx = -1;
  let bestDist = Infinity;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const ix = ix0 + dx;
      const iy = iy0 + dy;
      if (ix < 0 || ix >= nx || iy < 0 || iy >= ny) continue;
      const idx = iy * nx + ix;
      if (landMask[idx] === 1 && depthM[idx] > 0) {
        const d = dx * dx + dy * dy;
        if (d < bestDist) {
          bestDist = d;
          bestIdx = idx;
        }
      }
    }
  }
  if (bestIdx < 0) return null;
  return { ix: bestIdx % nx, iy: Math.floor(bestIdx / nx), depthM: depthM[bestIdx] };
}

function stepPhysicsOnce() {
  const { nx, ny, eta, u, v, depthM, landMask, dxRow, dy, dt, sponge } = s;
  const gDt = GRAVITY * dt;
  const friction = 0.9994;

  // 1. Update zonal & meridional velocities from surface slope -g * ∇η
  for (let iy = 0; iy < ny; iy++) {
    const invDx = gDt / dxRow[iy];
    const row = iy * nx;
    for (let ix = 0; ix < nx - 1; ix++) {
      const i = row + ix;
      if (landMask[i] === 1 && landMask[i + 1] === 1) {
        u[i] = u[i] * friction - invDx * (eta[i + 1] - eta[i]);
      } else {
        u[i] = 0; // Reflective coastal wall
      }
    }
  }
  const invDy = gDt / dy;
  for (let iy = 0; iy < ny - 1; iy++) {
    const row = iy * nx;
    for (let ix = 0; ix < nx; ix++) {
      const i = row + ix;
      if (landMask[i] === 1 && landMask[i + nx] === 1) {
        v[i] = v[i] * friction - invDy * (eta[i + nx] - eta[i]);
      } else {
        v[i] = 0; // Reflective coastal wall
      }
    }
  }

  // 2. Update free-surface elevation η from flux divergence -∇·(H * vel)
  for (let iy = 1; iy < ny - 1; iy++) {
    const invDx = dt / dxRow[iy];
    const invDyC = dt / dy;
    const row = iy * nx;
    for (let ix = 1; ix < nx - 1; ix++) {
      const i = row + ix;
      if (landMask[i] === 0) {
        eta[i] = 0;
        continue;
      }
      const hE = landMask[i + 1] ? 0.5 * (depthM[i] + depthM[i + 1]) : 0;
      const hW = landMask[i - 1] ? 0.5 * (depthM[i] + depthM[i - 1]) : 0;
      const hS = landMask[i + nx] ? 0.5 * (depthM[i] + depthM[i + nx]) : 0;
      const hN = landMask[i - nx] ? 0.5 * (depthM[i] + depthM[i - nx]) : 0;

      const fluxDiv =
        (hE * u[i] - hW * u[i - 1]) * invDx +
        (hS * v[i] - hN * v[i - nx]) * invDyC;

      let nextEta = (eta[i] - fluxDiv) * sponge[i];
      if (!Number.isFinite(nextEta)) nextEta = 0;
      // Guard rare numerical overshoot right on sharp steep corners
      eta[i] = Math.max(-28, Math.min(28, nextEta));
    }
  }

  // Open-edge zero-gradient radiation taper
  for (let ix = 0; ix < nx; ix++) {
    eta[ix] *= 0.9;
    eta[(ny - 1) * nx + ix] *= 0.9;
  }
  for (let iy = 0; iy < ny; iy++) {
    eta[iy * nx] *= 0.9;
    eta[iy * nx + (nx - 1)] *= 0.9;
  }

  s.simTimeS += dt;

  // 3. Update live port arrival telemetry (first time |η| crosses ARRIVAL_THRESHOLD_M)
  for (const p of s.ports) {
    const idx = p.iy * nx + p.ix;
    const amp = eta[idx];
    const absAmp = Math.abs(amp);
    p.meta.currentAmpM = amp;
    if (absAmp > p.meta.peakAmpM) p.meta.peakAmpM = absAmp;
    if (p.meta.arrivalTimeS === null && absAmp >= ARRIVAL_THRESHOLD_M) {
      p.meta.arrivalTimeS = s.simTimeS;
    }
  }
}

function emitFrame() {
  const { nx, ny, eta, depthM, bounds, source } = s;
  let maxAmp = 0;
  let minAmp = 0;
  let maxDistKm = 0;
  let frontLat = source.lat;
  let frontLon = source.lon;
  let frontDepthM = Math.max(50, s.maxDepthM * 0.6);

  const dLatStep = (bounds.latMax - bounds.latMin) / ny;
  const dLonStep = (bounds.lonMax - bounds.lonMin) / nx;

  for (let iy = 0; iy < ny; iy++) {
    const lat = bounds.latMax - (iy + 0.5) * dLatStep;
    const row = iy * nx;
    for (let ix = 0; ix < nx; ix++) {
      const i = row + ix;
      const e = eta[i];
      if (e > maxAmp) maxAmp = e;
      if (e < minAmp) minAmp = e;
      if (Math.abs(e) >= 0.04) {
        const lon = bounds.lonMin + (ix + 0.5) * dLonStep;
        const dKm = haversineKm(source.lat, source.lon, lat, lon);
        if (dKm > maxDistKm) {
          maxDistKm = dKm;
          frontLat = lat;
          frontLon = lon;
          frontDepthM = depthM[i];
        }
      }
    }
  }

  const maxSpeedKmh = Math.sqrt(GRAVITY * Math.max(20, frontDepthM)) * 3.6;

  // Send a transferable copy so the solver retains its live `eta` buffer intact
  const etaCopy = new Float32Array(eta);
  const metrics: TsunamiMetrics = {
    simTimeS: s.simTimeS,
    durationS: s.durationS,
    cflDtS: s.dt,
    maxAmpM: Math.max(maxAmp, Math.abs(minAmp)),
    minAmpM: minAmp,
    maxSpeedKmh,
    propagationDistKm: maxDistKm,
    frontLat,
    frontLon,
    maxDepthM: s.maxDepthM,
    derivedMw: s.derivedMw,
    seismicMomentNm: s.seismicMomentNm,
    running: s.running,
    completed: s.simTimeS >= s.durationS,
    gridNx: nx,
    gridNy: ny,
    bathymetrySource: s.bathymetrySource,
    ports: s.ports.map((p) => ({ ...p.meta })),
  };

  self.postMessage({ type: 'frame', eta: etaCopy, metrics }, [etaCopy.buffer]);
}

function startLoop() {
  stopTimer();
  s.running = true;
  // Target ~20 FPS worker frames -> silky smooth globe update with tiny CPU footprint
  s.timerId = self.setInterval(() => {
    if (!s.running || !s.initialized) return;
    if (s.simTimeS >= s.durationS) {
      s.running = false;
      stopTimer();
      emitFrame();
      return;
    }
    const simAdvanceTargetS = Math.max(1.5, s.speedMult * 12.0);
    const steps = Math.max(1, Math.min(22, Math.round(simAdvanceTargetS / s.dt)));
    for (let k = 0; k < steps; k++) {
      stepPhysicsOnce();
      if (s.simTimeS >= s.durationS) break;
    }
    emitFrame();
  }, 55);
}

self.onmessage = (ev: MessageEvent<WorkerInMsg>) => {
  const msg = ev.data;
  if (msg.type === 'init') {
    stopTimer();
    s.nx = msg.nx;
    s.ny = msg.ny;
    s.bounds = msg.bounds;
    s.landMask = msg.landMask;
    s.depthM = msg.depthM;
    s.maxDepthM = msg.maxDepthM;
    s.bathymetrySource = msg.bathymetrySource;
    s.source = msg.source;
    s.durationS = Math.max(600, msg.source.durationHours * 3600);
    s.simTimeS = 0;

    buildSpongeAndMetrics(s.nx, s.ny, s.bounds);
    const okada = computeOkadaInitialSurface(s.bounds, s.nx, s.ny, s.landMask, s.source);
    s.eta0 = okada.displacementM;
    s.eta = new Float32Array(okada.displacementM);
    s.u = new Float32Array(s.nx * s.ny);
    s.v = new Float32Array(s.nx * s.ny);
    s.derivedMw = okada.derivedMw;
    s.seismicMomentNm = okada.seismicMomentNm;

    s.ports = [];
    for (const p of msg.ports) {
      const mapped = mapPortToOceanCell(p.lat, p.lon);
      if (!mapped) continue;
      s.ports.push({
        ix: mapped.ix,
        iy: mapped.iy,
        meta: {
          portId: p.id,
          code: p.code,
          name: p.name,
          lat: p.lat,
          lon: p.lon,
          distanceKm: haversineKm(msg.source.lat, msg.source.lon, p.lat, p.lon),
          localDepthM: mapped.depthM,
          arrivalTimeS: null,
          peakAmpM: 0,
          currentAmpM: 0,
        },
      });
    }
    s.ports.sort((a, b) => a.meta.distanceKm - b.meta.distanceKm);

    s.initialized = true;
    s.running = false;
    emitFrame();
  } else if (msg.type === 'start') {
    if (typeof msg.speedMultiplier === 'number') s.speedMult = msg.speedMultiplier;
    if (!s.initialized) return;
    if (s.simTimeS >= s.durationS) {
      s.eta.set(s.eta0);
      s.u.fill(0);
      s.v.fill(0);
      s.simTimeS = 0;
      for (const p of s.ports) {
        p.meta.arrivalTimeS = null;
        p.meta.peakAmpM = 0;
        p.meta.currentAmpM = 0;
      }
    }
    startLoop();
  } else if (msg.type === 'pause') {
    if (typeof msg.speedMultiplier === 'number') s.speedMult = msg.speedMultiplier;
    s.running = false;
    stopTimer();
    if (s.initialized) emitFrame();
  } else if (msg.type === 'reset') {
    s.running = false;
    stopTimer();
    if (s.initialized) {
      s.eta.set(s.eta0);
      s.u.fill(0);
      s.v.fill(0);
      s.simTimeS = 0;
      for (const p of s.ports) {
        p.meta.arrivalTimeS = null;
        p.meta.peakAmpM = 0;
        p.meta.currentAmpM = 0;
      }
      emitFrame();
    }
  } else if (msg.type === 'dispose') {
    stopTimer();
    s.running = false;
    s.initialized = false;
  }
};
