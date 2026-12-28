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
  { id: 'world', label: 'WORLD', lat: 18, lon: 42, altM: 18500000 },
  { id: 'singapore', label: 'SINGAPORE', lat: 1.26, lon: 103.85, altM: 190000, bbox: '0.0,101.0,4.0,106.0' },
  { id: 'channel', label: 'CHANNEL', lat: 51.05, lon: 1.85, altM: 320000, bbox: '49.0,-2.0,53.0,6.0' },
  { id: 'med', label: 'MED', lat: 37.5, lon: 14.2, altM: 680000, bbox: '35.0,10.0,41.0,18.0' },
  { id: 'suez', label: 'SUEZ', lat: 29.97, lon: 32.55, altM: 280000, bbox: '26.0,31.0,32.0,37.0' },
  { id: 'hormuz', label: 'HORMUZ', lat: 26.2, lon: 56.25, altM: 380000, bbox: '23.0,53.0,28.0,59.0' },
  { id: 'tokyo', label: 'TOKYO', lat: 35.3, lon: 139.8, altM: 220000, bbox: '33.0,138.0,37.0,142.0' },
  { id: 'us_east', label: 'US EAST', lat: 39.5, lon: -73.0, altM: 480000, bbox: '36.0,-76.0,42.0,-70.0' },
  { id: 'us_west', label: 'US WEST', lat: 33.72, lon: -118.27, altM: 240000, bbox: '31.0,-122.0,36.0,-116.0' },
  { id: 'panama', label: 'PANAMA', lat: 9.1, lon: -79.7, altM: 260000, bbox: '7.0,-82.0,11.0,-78.0' },
  { id: 'sydney', label: 'SYDNEY', lat: -33.86, lon: 151.3, altM: 240000, bbox: '-36.0,149.0,-31.0,154.0' },
  { id: 'mumbai', label: 'MUMBAI', lat: 18.93, lon: 72.86, altM: 220000, bbox: '15.0,69.0,22.0,74.0' },
  { id: 'colombo', label: 'COLOMBO', lat: 6.94, lon: 79.84, altM: 260000, bbox: '4.0,77.0,10.0,83.0' },
  { id: 'capetown', label: 'CAPE TOWN', lat: -33.9, lon: 18.42, altM: 280000, bbox: '-36.0,16.0,-31.0,21.0' },
  { id: 'santos', label: 'SANTOS', lat: -23.98, lon: -46.3, altM: 280000, bbox: '-26.0,-49.0,-22.0,-42.0' },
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
      <rect x="3" y="3" width="${size - 6}" height="${size - 6}" rx="2" fill="rgba(0,168,255,0.22)" stroke="#00E5FF" stroke-width="1.5" stroke-dasharray="4 3"/>
      <path d="M2 10V2h8M${size - 10} 2h8v8M2 ${size - 10}v8h8M${size - 10} ${size - 2}h8v-8" fill="none" stroke="#FFFFFF" stroke-width="2"/>
      ${arrow}
    </svg>`;
  } else if (state === 'moving') {
    const box = boxEnabled
      ? `<rect x="2" y="2" width="${size - 4}" height="${size - 4}" rx="1.5" fill="rgba(0,150,255,0.20)" stroke="#00B8FF" stroke-width="1.4"/>
         <path d="M2 7V2h5M${size - 7} 2h5v5M2 ${size - 7}v5h5M${size - 7} ${size - 2}h5v-5" fill="none" stroke="#7DF3FF" stroke-width="1.6"/>`
      : '';
    const arrow =
      validHeading !== null
        ? `<g transform="rotate(${validHeading} ${cx} ${cy})"><polygon points="${cx},${cy - 6} ${cx + 4},${cy + 5} ${cx},${cy + 2.5} ${cx - 4},${cy + 5}" fill="#00E5FF" stroke="#021426" stroke-width="0.6"/></g>`
        : `<circle cx="${cx}" cy="${cy}" r="3" fill="#00E5FF"/>`;
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${box}${arrow}</svg>`;
  } else {
    const box = boxEnabled
      ? `<rect x="2" y="2" width="${size - 4}" height="${size - 4}" rx="1" fill="rgba(14,116,184,0.22)" stroke="#38BDF8" stroke-width="1.1"/>`
      : '';
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${box}<circle cx="${cx}" cy="${cy}" r="2.2" fill="#7DD3FC"/></svg>`;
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
