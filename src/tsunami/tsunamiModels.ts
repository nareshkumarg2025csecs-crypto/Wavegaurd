/**
 * Data models & historical earthquake presets for the WAVEGUARD 3D Tsunami Space Simulation.
 * Historical fault parameters are approximate published reference values (USGS / literature).
 * Numerical wave outputs are SIMULATED via shallow-water equations — NOT observed sea-level records.
 */

export type DataProvenance =
  | 'HISTORICAL_REFERENCE'
  | 'USER_CONFIGURED'
  | 'SIMULATED_SWE';

export interface DomainBounds {
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
}

export interface EarthquakeSourceParams {
  lat: number;
  lon: number;
  magnitudeMw: number;
  depthKm: number;
  faultLengthKm: number;
  faultWidthKm: number;
  slipM: number;
  strikeDeg: number; // Clockwise from North (0–360)
  dipDeg: number; // 0–90
  rakeDeg: number; // 90 = pure thrust/reverse
  durationHours: number;
}

export interface TsunamiPreset {
  id: string;
  label: string;
  shortLabel: string;
  year: number;
  region: string;
  provenance: DataProvenance;
  description: string;
  domain: DomainBounds;
  source: EarthquakeSourceParams;
  cameraSpaceAltM: number;
  cameraRegionalAltM: number;
}

export interface TsunamiVizFlags {
  wavefront: boolean;
  amplitudeField: boolean;
  epicentreFault: boolean;
  affectedPorts: boolean;
  bathymetryHint: boolean;
}

export interface PortEtaEntry {
  portId: string;
  code: string;
  name: string;
  lat: number;
  lon: number;
  distanceKm: number;
  localDepthM: number;
  arrivalTimeS: number | null; // null until wave crosses detection threshold
  peakAmpM: number;
  currentAmpM: number;
}

export interface TsunamiMetrics {
  simTimeS: number;
  durationS: number;
  cflDtS: number;
  maxAmpM: number;
  minAmpM: number;
  maxSpeedKmh: number;
  propagationDistKm: number;
  frontLat: number;
  frontLon: number;
  maxDepthM: number;
  derivedMw: number;
  seismicMomentNm: number;
  running: boolean;
  completed: boolean;
  gridNx: number;
  gridNy: number;
  bathymetrySource: string;
  ports: PortEtaEntry[];
}

export const DEFAULT_VIZ_FLAGS: TsunamiVizFlags = {
  wavefront: true,
  amplitudeField: true,
  epicentreFault: true,
  affectedPorts: true,
  bathymetryHint: false,
};

export const TSUNAMI_SPACE_PRESETS: TsunamiPreset[] = [
  {
    id: 'indian_ocean_2004',
    label: '2004 Indian Ocean (Sumatra–Andaman)',
    shortLabel: '2004 Sumatra Mw 9.1',
    year: 2004,
    region: 'Indian Ocean / Bay of Bengal',
    provenance: 'HISTORICAL_REFERENCE',
    description:
      'Approximate Sunda megathrust rupture parameters (USGS reference). Propagates across the Bay of Bengal toward Andaman, Sri Lanka, and Chennai.',
    domain: { lonMin: 55, lonMax: 108, latMin: -20, latMax: 25 },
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
    cameraSpaceAltM: 11500000,
    cameraRegionalAltM: 4200000,
  },
  {
    id: 'makran_1945',
    label: '1945 Makran Subduction Zone',
    shortLabel: '1945 Makran Mw 8.1',
    year: 1945,
    region: 'Arabian Sea',
    provenance: 'HISTORICAL_REFERENCE',
    description:
      'Illustrative source model for the Makran trench thrust event affecting the northern Arabian Sea & western Indian coast.',
    domain: { lonMin: 50, lonMax: 82, latMin: 0, latMax: 28 },
    source: {
      lat: 25.15,
      lon: 63.48,
      magnitudeMw: 8.1,
      depthKm: 15,
      faultLengthKm: 200,
      faultWidthKm: 70,
      slipM: 7,
      strikeDeg: 270,
      dipDeg: 10,
      rakeDeg: 90,
      durationHours: 4,
    },
    cameraSpaceAltM: 9200000,
    cameraRegionalAltM: 3200000,
  },
  {
    id: 'tohoku_2011',
    label: '2011 Tōhoku-oki (Japan)',
    shortLabel: '2011 Tōhoku Mw 9.0',
    year: 2011,
    region: 'Western Pacific',
    provenance: 'HISTORICAL_REFERENCE',
    description:
      'Approximate Japan Trench megathrust parameters showing deep-ocean Pacific propagation & western coastal shoaling.',
    domain: { lonMin: 128, lonMax: 168, latMin: 22, latMax: 48 },
    source: {
      lat: 38.297,
      lon: 142.373,
      magnitudeMw: 9.0,
      depthKm: 29,
      faultLengthKm: 450,
      faultWidthKm: 180,
      slipM: 20,
      strikeDeg: 198,
      dipDeg: 14,
      rakeDeg: 88,
      durationHours: 3,
    },
    cameraSpaceAltM: 10000000,
    cameraRegionalAltM: 3600000,
  },
  {
    id: 'valdivia_1960',
    label: '1960 Valdivia (Chile)',
    shortLabel: '1960 Chile Mw 9.5',
    year: 1960,
    region: 'Southeast Pacific',
    provenance: 'HISTORICAL_REFERENCE',
    description:
      'Approximate Nazca-South America subduction rupture — largest instrumentally recorded earthquake.',
    domain: { lonMin: -115, lonMax: -65, latMin: -55, latMax: -12 },
    source: {
      lat: -38.143,
      lon: -73.407,
      magnitudeMw: 9.5,
      depthKm: 25,
      faultLengthKm: 920,
      faultWidthKm: 150,
      slipM: 24,
      strikeDeg: 10,
      dipDeg: 18,
      rakeDeg: 100,
      durationHours: 4,
    },
    cameraSpaceAltM: 11500000,
    cameraRegionalAltM: 4200000,
  },
];

export function formatSimDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}
