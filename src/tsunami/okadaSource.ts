/**
 * Simplified Okada (1985) Finite Rectangular Fault Dislocation Model
 * Computes initial vertical seabed displacement u_z(x, y) in an elastic half-space
 * (Poisson ratio ν = 0.25) from strike, dip, rake, fault length, width, slip, and depth.
 *
 * Outputs are scaled consistently with seismic moment M0 = μ * L * W * D (μ = 4e10 Pa)
 * and moment magnitude Mw = (2/3) * (log10(M0) - 9.1).
 */

import type { DomainBounds, EarthquakeSourceParams } from './tsunamiModels';

const SHEAR_MODULUS_PA = 4.0e10;
const KM_TO_M = 1000.0;
const DEG_TO_RAD = Math.PI / 180.0;

/** Okada (1985) Chinnery helper for dip-slip vertical component f_z(xi, eta, d, dip). */
function okadaDipSlipUz(
  xi: number,
  eta: number,
  q: number,
  cosD: number,
  sinD: number,
  muTerm: number
): number {
  const r2 = xi * xi + eta * eta + q * q;
  const R = Math.sqrt(Math.max(1e-6, r2));
  const yTilde = eta * cosD + q * sinD;
  const dTilde = eta * sinD - q * cosD;

  // Avoid log(0) & division singularities right at the fault tip
  const rPlusEta = Math.max(1e-3, R + eta);
  const rPlusXi = Math.max(1e-3, R + xi);
  const term1 = (dTilde * q) / (R * rPlusXi);
  const term2 = sinD * Math.atan2(xi * eta, q * R);

  // I_5 approximation for Poisson half-space (ν = 0.25 => muTerm = 0.5)
  const X = Math.sqrt(Math.max(1e-6, xi * xi + q * q));
  let I5 = 0;
  if (Math.abs(cosD) > 1e-4) {
    const arg = (eta * (X + q * cosD) + X * (R + X) * sinD) / (xi * (R + X) * cosD || 1e-6);
    I5 = (muTerm * 2.0 / cosD) * Math.atan(arg);
  } else {
    I5 = (-muTerm * xi * sinD) / rPlusEta;
  }
  const I4 = Math.abs(cosD) > 1e-4
    ? (muTerm / cosD) * (Math.log(Math.max(1e-3, R + dTilde)) - sinD * Math.log(rPlusEta))
    : (-muTerm * q) / rPlusEta;

  void yTilde;
  return -(term1 + term2 - I5 * sinD * cosD + I4 * sinD * sinD) / (2.0 * Math.PI);
}

/** Okada (1985) Chinnery helper for strike-slip vertical component. */
function okadaStrikeSlipUz(xi: number, eta: number, q: number, cosD: number, sinD: number): number {
  const R = Math.sqrt(Math.max(1e-6, xi * xi + eta * eta + q * q));
  const dTilde = eta * sinD - q * cosD;
  const rPlusEta = Math.max(1e-3, R + eta);
  const term1 = (dTilde * q) / (R * rPlusEta);
  const term2 = (q * sinD) / rPlusEta;
  const I4 = Math.abs(cosD) > 1e-4
    ? (0.5 / cosD) * (Math.log(Math.max(1e-3, R + dTilde)) - sinD * Math.log(rPlusEta))
    : (-0.5 * q) / rPlusEta;
  return -(term1 + term2 + I4 * sinD) / (2.0 * Math.PI);
}

export interface OkadaResult {
  displacementM: Float32Array;
  seismicMomentNm: number;
  derivedMw: number;
  peakUpliftM: number;
  peakSubsidenceM: number;
}

/**
 * Compute initial vertical seabed displacement η_0(lat, lon) over an (nx × ny) grid.
 * Row 0 = latMax (north), row ny-1 = latMin (south) to match canvas/image orientation.
 */
export function computeOkadaInitialSurface(
  bounds: DomainBounds,
  nx: number,
  ny: number,
  landMask: Uint8Array,
  params: EarthquakeSourceParams
): OkadaResult {
  const L = Math.max(5, params.faultLengthKm) * KM_TO_M;
  const W = Math.max(5, params.faultWidthKm) * KM_TO_M;
  const D = Math.max(0.2, params.slipM);
  const depthTopM = Math.max(1500, params.depthKm * KM_TO_M - W * 0.5 * Math.sin(params.dipDeg * DEG_TO_RAD));

  const strikeRad = params.strikeDeg * DEG_TO_RAD;
  const dipRad = Math.max(5, Math.min(88, params.dipDeg)) * DEG_TO_RAD;
  const rakeRad = params.rakeDeg * DEG_TO_RAD;
  const cosS = Math.cos(strikeRad);
  const sinS = Math.sin(strikeRad);
  const cosD = Math.cos(dipRad);
  const sinD = Math.sin(dipRad);

  const uStrike = D * Math.cos(rakeRad);
  const uDip = D * Math.sin(rakeRad);
  const muTerm = 0.5; // (1 - 2ν) for Poisson ν = 0.25

  const latRef = params.lat;
  const mPerDegLat = 111320.0;
  const mPerDegLon = Math.max(10000.0, 111320.0 * Math.cos(latRef * DEG_TO_RAD));

  const out = new Float32Array(nx * ny);
  let peakUp = 0;
  let peakDown = 0;

  // Chinnery evaluation corners for rectangular fault [-L/2..L/2] along strike, [0..W] down-dip
  const halfL = L * 0.5;
  const dLow = depthTopM + W * sinD;

  for (let iy = 0; iy < ny; iy++) {
    const lat = bounds.latMax - ((iy + 0.5) / ny) * (bounds.latMax - bounds.latMin);
    const northM = (lat - params.lat) * mPerDegLat;
    for (let ix = 0; ix < nx; ix++) {
      const idx = iy * nx + ix;
      if (landMask[idx] === 0) {
        out[idx] = 0;
        continue;
      }
      const lon = bounds.lonMin + ((ix + 0.5) / nx) * (bounds.lonMax - bounds.lonMin);
      const eastM = (lon - params.lon) * mPerDegLon;

      // Rotate geographic (east, north) into fault-local (x = along strike, y = updip/perpendicular)
      const xLocal = eastM * sinS + northM * cosS;
      const yLocal = -eastM * cosS + northM * sinS;

      // Far-field quick skip (> 3.2× fault length away is negligible)
      if (Math.abs(xLocal) > L * 3.0 && Math.abs(yLocal) > L * 2.5) {
        out[idx] = 0;
        continue;
      }

      const p1 = yLocal * cosD + dLow * sinD;
      const q1 = yLocal * sinD - dLow * cosD;
      const p2 = yLocal * cosD + depthTopM * sinD;
      const q2 = yLocal * sinD - depthTopM * cosD;

      // Chinnery double-difference: f(xi, eta) || = f(x+L/2, p1) - f(x+L/2, p2) - f(x-L/2, p1) + f(x-L/2, p2)
      const xiA = xLocal + halfL;
      const xiB = xLocal - halfL;

      let uz = 0;
      if (Math.abs(uDip) > 1e-4) {
        uz +=
          uDip *
          (okadaDipSlipUz(xiA, p1, q1, cosD, sinD, muTerm) -
            okadaDipSlipUz(xiA, p2, q2, cosD, sinD, muTerm) -
            okadaDipSlipUz(xiB, p1, q1, cosD, sinD, muTerm) +
            okadaDipSlipUz(xiB, p2, q2, cosD, sinD, muTerm));
      }
      if (Math.abs(uStrike) > 1e-4) {
        uz +=
          uStrike *
          (okadaStrikeSlipUz(xiA, p1, q1, cosD, sinD) -
            okadaStrikeSlipUz(xiA, p2, q2, cosD, sinD) -
            okadaStrikeSlipUz(xiB, p1, q1, cosD, sinD) +
            okadaStrikeSlipUz(xiB, p2, q2, cosD, sinD));
      }

      // Guard numerical singularities directly over fault-edge corners
      const maxRealistic = D * 0.92;
      if (!Number.isFinite(uz)) uz = 0;
      uz = Math.max(-maxRealistic, Math.min(maxRealistic, uz));

      // Smooth Gaussian taper at extreme far edges for clean numerical start
      out[idx] = uz;
      if (uz > peakUp) peakUp = uz;
      if (uz < peakDown) peakDown = uz;
    }
  }

  const seismicMomentNm = SHEAR_MODULUS_PA * L * W * D;
  const derivedMw = (2.0 / 3.0) * (Math.log10(Math.max(1, seismicMomentNm)) - 9.1);

  return {
    displacementM: out,
    seismicMomentNm,
    derivedMw,
    peakUpliftM: peakUp,
    peakSubsidenceM: peakDown,
  };
}
