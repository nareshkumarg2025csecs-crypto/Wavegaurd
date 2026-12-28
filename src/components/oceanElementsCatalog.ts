/**
 * 13 Useful Ocean & Maritime Elements for the WAVEGUARD CesiumJS Digital Twin.
 * ALL vessel & submerged-vehicle positions are ILLUSTRATIVE DEMO paths around
 * the Bay of Bengal / Chennai corridor — NEVER claimed as live AIS tracking.
 */

export type OceanElementKind =
  | 'cargo'
  | 'container'
  | 'tanker'
  | 'research'
  | 'patrol'
  | 'fishing'
  | 'tug'
  | 'submarine'
  | 'rov'
  | 'buoy'
  | 'cable'
  | 'sanctuary'
  | 'wave_farm';

export interface OceanElementDef {
  id: string;
  name: string;
  kind: OceanElementKind;
  category: 'Surface Ship' | 'Submerged' | 'Infrastructure' | 'Zone';
  lat: number;
  lon: number;
  depthM: number; // 0 = surface, negative = submerged
  speedKt: number;
  headingDeg: number;
  color: string;
  orbitRadiusDeg?: number;
  orbitSpeed?: number;
  role: string;
  safetyZoneNote: string;
  path?: Array<[number, number]>; // [lon, lat] for cable/route overlays
}

export const OCEAN_ELEMENTS: OceanElementDef[] = [
  {
    id: 'EL-CONTAINER-01',
    name: 'MV Bay Pioneer (Container Cargo)',
    kind: 'container',
    category: 'Surface Ship',
    lat: 13.06,
    lon: 80.78,
    depthM: 0,
    speedKt: 17.5,
    headingDeg: 25,
    color: '#F59E0B',
    orbitRadiusDeg: 0.22,
    orbitSpeed: 0.035,
    role: 'Deep-sea container cargo ship transiting Chennai–Visakhapatnam lane.',
    safetyZoneNote: 'Maintains >5 km clearance outside WAVEGUARD buoy zone.',
  },
  {
    id: 'EL-BULK-02',
    name: 'MV Coromandel Ore (Bulk Carrier)',
    kind: 'cargo',
    category: 'Surface Ship',
    lat: 13.38,
    lon: 80.66,
    depthM: 0,
    speedKt: 12.8,
    headingDeg: 195,
    color: '#FB923C',
    orbitRadiusDeg: 0.19,
    orbitSpeed: 0.024,
    role: 'Bulk coal & mineral cargo vessel approaching Kamarajar/Ennore fairway.',
    safetyZoneNote: 'Monitor wake waves when passing within 10 km.',
  },
  {
    id: 'EL-TANKER-03',
    name: 'MT Bengal Horizon (LNG / Oil Tanker)',
    kind: 'tanker',
    category: 'Surface Ship',
    lat: 12.82,
    lon: 80.92,
    depthM: 0,
    speedKt: 13.4,
    headingDeg: 340,
    color: '#EF4444',
    orbitRadiusDeg: 0.26,
    orbitSpeed: 0.02,
    role: 'Energy tanker following offshore deepwater separation corridor.',
    safetyZoneNote: 'High-exclusion safety vessel — zero proximity allowed.',
  },
  {
    id: 'EL-RESEARCH-04',
    name: 'RV Sagar Anveshan (Research Vessel)',
    kind: 'research',
    category: 'Surface Ship',
    lat: 13.15,
    lon: 80.52,
    depthM: 0,
    speedKt: 8.6,
    headingDeg: 90,
    color: '#38BDF8',
    orbitRadiusDeg: 0.11,
    orbitSpeed: 0.04,
    role: 'Oceanography vessel collecting CTD, wave & bathymetry calibration runs.',
    safetyZoneNote: 'Authorized deployment & maintenance vessel for WAVEGUARD.',
  },
  {
    id: 'EL-PATROL-05',
    name: 'ICG Marina Guard (Patrol Boat)',
    kind: 'patrol',
    category: 'Surface Ship',
    lat: 13.21,
    lon: 80.42,
    depthM: 0,
    speedKt: 22.0,
    headingDeg: 155,
    color: '#A78BFA',
    orbitRadiusDeg: 0.09,
    orbitSpeed: 0.075,
    role: 'Fast coastal patrol & maritime security response boat.',
    safetyZoneNote: 'Enforces protected exclusion perimeter around offshore gear.',
  },
  {
    id: 'EL-FISHING-06',
    name: 'FV Thiruvalluvar (Fishing Trawler)',
    kind: 'fishing',
    category: 'Surface Ship',
    lat: 12.96,
    lon: 80.37,
    depthM: 0,
    speedKt: 6.4,
    headingDeg: 45,
    color: '#34D399',
    orbitRadiusDeg: 0.07,
    orbitSpeed: 0.045,
    role: 'Nearshore artisan fishing trawler operating along Coromandel shelf.',
    safetyZoneNote: 'Requires high-visibility buoy beacon to avoid net entanglement.',
  },
  {
    id: 'EL-TUG-07',
    name: 'AT Ennore Assist (Harbor Tug)',
    kind: 'tug',
    category: 'Surface Ship',
    lat: 13.26,
    lon: 80.38,
    depthM: 0,
    speedKt: 8.2,
    headingDeg: 110,
    color: '#FACC15',
    orbitRadiusDeg: 0.035,
    orbitSpeed: 0.055,
    role: 'Port escort tug & anchor-handling utility craft near Ennore breakwater.',
    safetyZoneNote: 'Supports tow-out & mooring anchor recovery operations.',
  },
  {
    id: 'EL-SUB-08',
    name: 'AUV-Nautilus-01 (Autonomous Submarine)',
    kind: 'submarine',
    category: 'Submerged',
    lat: 13.09,
    lon: 80.61,
    depthM: -180,
    speedKt: 4.5,
    headingDeg: 270,
    color: '#00E5FF',
    orbitRadiusDeg: 0.13,
    orbitSpeed: 0.03,
    role: 'Uncrewed autonomous submarine mapping shelf bathymetry & current shear.',
    safetyZoneNote: 'Submerged at -180 m; surfaces periodically for telemetry uplink.',
  },
  {
    id: 'EL-ROV-09',
    name: 'ROV-Abyss-02 (Deep-Sea Survey ROV)',
    kind: 'rov',
    category: 'Submerged',
    lat: 13.18,
    lon: 80.82,
    depthM: -850,
    speedKt: 1.8,
    headingDeg: 180,
    color: '#2DD4BF',
    orbitRadiusDeg: 0.05,
    orbitSpeed: 0.02,
    role: 'Tethered deep-sea ROV inspecting subsea mooring anchors & power cables.',
    safetyZoneNote: 'Operates at -850 m along continental slope.',
  },
  {
    id: 'EL-DART-10',
    name: 'DART-BOB-04 (Tsunami / Weather Buoy)',
    kind: 'buoy',
    category: 'Infrastructure',
    lat: 13.45,
    lon: 81.15,
    depthM: 0,
    speedKt: 0,
    headingDeg: 0,
    color: '#60A5FA',
    role: 'Moored deep-ocean tsunami pressure & surface meteorological reference buoy.',
    safetyZoneNote: 'Fixed mooring — useful cross-check against WAVEGUARD sensor drift.',
  },
  {
    id: 'EL-CABLE-11',
    name: 'Chennai–Andaman Subsea Power/Fiber Cable',
    kind: 'cable',
    category: 'Infrastructure',
    lat: 13.05,
    lon: 80.32,
    depthM: -1400,
    speedKt: 0,
    headingDeg: 96,
    color: '#22D3EE',
    path: [
      [80.28, 13.04],
      [81.1, 12.85],
      [82.8, 12.55],
      [85.5, 12.2],
      [89.0, 11.9],
      [92.73, 11.66],
    ],
    role: 'High-capacity undersea fiber/power corridor linking mainland coast to islands.',
    safetyZoneNote: 'No-anchoring zone within 500 m of subsea cable centerline.',
  },
  {
    id: 'EL-SANCTUARY-12',
    name: 'Coromandel Marine Sanctuary Buffer',
    kind: 'sanctuary',
    category: 'Zone',
    lat: 12.55,
    lon: 80.22,
    depthM: -12,
    speedKt: 0,
    headingDeg: 0,
    color: '#10B981',
    role: 'Coastal marine ecology & reef protection buffer south of Chennai.',
    safetyZoneNote: 'Illustrative low-impact ecological monitoring perimeter.',
  },
  {
    id: 'EL-FARM-13',
    name: 'WAVEGUARD Wave-Energy Pilot Array',
    kind: 'wave_farm',
    category: 'Zone',
    lat: 13.12,
    lon: 80.39,
    depthM: -28,
    speedKt: 0,
    headingDeg: 0,
    color: '#00E5FF',
    role: 'Proposed multi-buoy wave energy converter test array footprint.',
    safetyZoneNote: 'Primary protected operating zone (illustrative array boundary).',
  },
];
