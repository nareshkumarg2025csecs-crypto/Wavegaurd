/**
 * Shared types & God's Eye View "BLUE BOX" tactical SVG markers for
 * real-time global AIS ships backed by Open Waters AIS (/api/ocean/vessels/*).
 */

export interface LiveAisVessel {
  mmsi: number;
  name: string;
  lat: number;
  lon: number;
  sog: number | null;
  cog: number | null;
  heading: number | null;
  moving: boolean;
  type_code: number | null;
  type_label: string;
  flag: string | null;
  callsign: string | null;
  length_m: number | null;
  beam_m: number | null;
  destination: string | null;
  nav_status: number | null;
  position_at: string | null;
  source: string;
  region: string;
}

export interface LiveAisPayload {
  ok: boolean;
  mode: 'world' | 'viewport';
  data_type: string;
  source: string;
  attribution_url: string;
  fetched_at: string;
  total_observed: number;
  total_moving_observed: number;
  returned_count: number;
  moving_returned: number;
  corridor_errors: number;
  per_region: Record<string, { total: number; moving: number; shown: number }>;
  vessels: LiveAisVessel[];
  cached?: boolean;
  note: string;
}

export interface AisStatsPayload {
  ok: boolean;
  source?: string;
  events_per_second?: number;
  events_last_24h?: number;
  active_streams?: number;
}

export interface AisTrackPoint {
  lon: number;
  lat: number;
  timestamp?: string;
  sog?: number | null;
  cog?: number | null;
}

export interface AisRegionJump {
  id: string;
  label: string;
  lat: number;
  lon: number;
  altM: number;
  bbox?: string; // minLat,minLon,maxLat,maxLon
}

export const AIS_REGION_JUMPS: AisRegionJump[] = [
  { id: 'world', label: 'INDIAN OCEAN', lat: 4, lon: 80, altM: 8800000 },
  { id: 'gujarat', label: 'GUJARAT', lat: 22.3, lon: 69.0, altM: 480000, bbox: '20.0,66.0,24.0,72.0' },
  { id: 'mumbai', label: 'MUMBAI', lat: 18.93, lon: 72.86, altM: 220000, bbox: '15.0,69.0,22.0,74.0' },
  { id: 'kochi', label: 'KOCHI', lat: 9.96, lon: 76.27, altM: 320000, bbox: '7.0,74.0,14.0,77.5' },
  { id: 'colombo', label: 'COLOMBO', lat: 6.94, lon: 79.84, altM: 260000, bbox: '4.0,77.0,10.0,83.0' },
  { id: 'andaman', label: 'ANDAMAN', lat: 9.2, lon: 95.8, altM: 580000, bbox: '5.0,92.0,13.0,99.0' },
  { id: 'singapore', label: 'SINGAPORE', lat: 1.26, lon: 103.85, altM: 190000, bbox: '0.0,101.0,4.0,106.0' },
  { id: 'hormuz', label: 'HORMUZ', lat: 26.2, lon: 56.25, altM: 380000, bbox: '23.0,53.0,28.0,59.0' },
  { id: 'perth', label: 'PERTH', lat: -32.05, lon: 115.7, altM: 420000, bbox: '-35.0,112.0,-29.0,117.0' },
  { id: 'suez', label: 'SUEZ', lat: 29.97, lon: 32.55, altM: 280000, bbox: '26.0,31.0,32.0,37.0' },
  { id: 'pacific', label: 'PACIFIC', lat: 18, lon: 162, altM: 14500000 },
  { id: 'channel', label: 'CHANNEL', lat: 51.05, lon: 1.85, altM: 320000, bbox: '49.0,-2.0,53.0,6.0' },
  { id: 'med', label: 'MED', lat: 37.5, lon: 14.2, altM: 680000, bbox: '35.0,10.0,41.0,18.0' },
  { id: 'tokyo', label: 'TOKYO', lat: 35.3, lon: 139.8, altM: 220000, bbox: '33.0,138.0,37.0,142.0' },
  { id: 'philippines', label: 'MANILA', lat: 14.58, lon: 120.94, altM: 360000, bbox: '12.0,118.0,17.0,123.0' },
  { id: 'sydney', label: 'SYDNEY', lat: -33.86, lon: 151.3, altM: 240000, bbox: '-36.0,149.0,-31.0,154.0' },
  { id: 'us_west', label: 'US WEST', lat: 33.72, lon: -118.27, altM: 240000, bbox: '31.0,-122.0,36.0,-116.0' },
  { id: 'panama', label: 'PANAMA', lat: 9.1, lon: -79.7, altM: 260000, bbox: '7.0,-82.0,11.0,-78.0' },
  { id: 'capetown', label: 'CAPE TOWN', lat: -33.9, lon: 18.42, altM: 280000, bbox: '-36.0,16.0,-31.0,21.0' },
  { id: 'santos', label: 'SANTOS', lat: -23.98, lon: -46.3, altM: 280000, bbox: '-26.0,-49.0,-22.0,-42.0' },
  { id: 'gibraltar', label: 'GIBRALTAR', lat: 36.12, lon: -5.35, altM: 360000, bbox: '34.0,-8.5,38.0,-3.0' },
];

const iconCache = new Map<string, string>();

/**
 * Generates and caches a crisp God's Eye View BLUE BOX reticle SVG data URL.
 * Angle is quantized to 15-degree steps so 1,000+ live vessels share ~24 textures at 60 FPS.
 */
export function getBlueBoxIcon(
  state: 'moving' | 'moored' | 'selected',
  headingDeg: number | null,
  boxEnabled = true
): string {
  const validHeading =
    headingDeg !== null && Number.isFinite(headingDeg)
      ? Math.round((((headingDeg % 360) + 360) % 360) / 15) * 15
      : null;
  const key = `${state}|${validHeading ?? 'none'}|${boxEnabled ? 1 : 0}`;
  const cached = iconCache.get(key);
  if (cached) return cached;

  const size = state === 'selected' ? 38 : state === 'moving' ? 24 : 16;
  const cx = size / 2;
  const cy = size / 2;

  let svg = '';
  if (state === 'selected') {
    const arrow =
      validHeading !== null
        ? `<g transform="rotate(${validHeading} ${cx} ${cy})"><polygon points="${cx},${cy - 8} ${cx + 5},${cy + 6} ${cx},${cy + 3} ${cx - 5},${cy + 6}" fill="#00E5FF"/></g>`
        : `<circle cx="${cx}" cy="${cy}" r="3.5" fill="#00E5FF"/>`;
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <rect x="4" y="4" width="${size - 8}" height="${size - 8}" rx="1.5" fill="rgba(0,184,255,0.22)" stroke="#00E5FF" stroke-width="1.4" stroke-dasharray="3 3"/>
      <path d="M1.5 11V1.5h9.5M${size - 11} 1.5h9.5v9.5M1.5 ${size - 11}v9.5h9.5M${size - 11} ${size - 1.5}h9.5v-9.5" fill="none" stroke="#FFFFFF" stroke-width="2.2"/>
      ${arrow}
    </svg>`;
  } else if (state === 'moving') {
    // Crisp God's Eye View open-corner tactical reticle + bright white/cyan heading glyph
    const box = boxEnabled
      ? `<path d="M2.5 8V2.5H8M${size - 8} 2.5H${size - 2.5}V8M2.5 ${size - 8}V${size - 2.5}H8M${size - 8} ${size - 2.5}H${size - 2.5}V${size - 8}" fill="none" stroke="#E0F7FF" stroke-width="1.7" stroke-linecap="square"/>
         <rect x="4" y="4" width="${size - 8}" height="${size - 8}" fill="rgba(0,168,255,0.18)" stroke="#00B8FF" stroke-width="0.9"/>`
      : '';
    const arrow =
      validHeading !== null
        ? `<g transform="rotate(${validHeading} ${cx} ${cy})"><polygon points="${cx},${cy - 5.5} ${cx + 3.6},${cy + 4.5} ${cx},${cy + 2} ${cx - 3.6},${cy + 4.5}" fill="#00E5FF" stroke="#FFFFFF" stroke-width="0.5"/></g>`
        : `<circle cx="${cx}" cy="${cy}" r="2.6" fill="#00E5FF"/>`;
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${box}${arrow}</svg>`;
  } else {
    // Stationary / moored vessel: muted slate-grey dot (NO blue highlight — blue is strictly reserved for MOVING objects!)
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${cx}" cy="${cy}" r="3.1" fill="#64748B" fill-opacity="0.72" stroke="#94A3B8" stroke-width="0.9"/>
    </svg>`;
  }

  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  iconCache.set(key, url);
  return url;
}

export function formatAisAge(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = Date.now() - Date.parse(iso);
  if (!Number.isFinite(ms) || ms < 0) return 'live';
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  return `${hr}h ${min % 60}m ago`;
}
