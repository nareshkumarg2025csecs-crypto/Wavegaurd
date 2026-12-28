/**
 * Verified Real Maritime Ports & Coastal Test Stations relevant to WAVEGUARD
 * (Chennai / Bay of Bengal primary deployment zone + Indian Ocean corridor).
 * Coordinates represent actual harbor/anchorage positions. Wave & current data
 * are fetched LIVE from /api/ocean/waves — never fabricated.
 */

export interface MaritimePort {
  id: string;
  code: string;
  name: string;
  country: string;
  basin: 'Bay of Bengal' | 'Arabian Sea' | 'Indian Ocean' | 'Andaman Sea';
  lat: number;
  lon: number;
  role: string;
}

export const MARITIME_PORTS: MaritimePort[] = [
  {
    id: 'INMAA',
    code: 'INMAA',
    name: 'Chennai Port',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 13.0844,
    lon: 80.2899,
    role: 'Primary WAVEGUARD coastal testbed & deepwater harbor',
  },
  {
    id: 'INENR',
    code: 'INENR',
    name: 'Kamarajar (Ennore) Port',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 13.2516,
    lon: 80.3268,
    role: 'North Chennai breakwater wave-exposure corridor',
  },
  {
    id: 'INKAT',
    code: 'INKAT',
    name: 'Kattupalli Port',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 13.3159,
    lon: 80.3460,
    role: 'Adjacent offshore buoy trial zone',
  },
  {
    id: 'INPNY',
    code: 'INPNY',
    name: 'Puducherry Port',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 11.9232,
    lon: 79.8355,
    role: 'Coromandel coast littoral drift monitoring station',
  },
  {
    id: 'INNPT',
    code: 'INNPT',
    name: 'Nagapattinam Port',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 10.7667,
    lon: 79.8500,
    role: 'Southern Bay of Bengal storm-surge corridor',
  },
  {
    id: 'INTUT',
    code: 'INTUT',
    name: 'V.O.C. Tuticorin Port',
    country: 'India',
    basin: 'Indian Ocean',
    lat: 8.7500,
    lon: 78.2167,
    role: 'Gulf of Mannar wind-wave & swell energy test site',
  },
  {
    id: 'INVTZ',
    code: 'INVTZ',
    name: 'Visakhapatnam Port',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 17.6983,
    lon: 83.2786,
    role: 'Major East Coast cyclone-resilience monitoring port',
  },
  {
    id: 'INPRT',
    code: 'INPRT',
    name: 'Paradip Port',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 20.2654,
    lon: 86.6763,
    role: 'Northern Bay of Bengal high-surge offshore port',
  },
  {
    id: 'INHAL',
    code: 'INHAL',
    name: 'Haldia Dock Complex',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 22.0289,
    lon: 88.0889,
    role: 'Estuarine tidal-wave interaction reference',
  },
  {
    id: 'INIXZ',
    code: 'INIXZ',
    name: 'Port Blair (Andaman)',
    country: 'India',
    basin: 'Andaman Sea',
    lat: 11.6683,
    lon: 92.7378,
    role: 'Deep-ocean island swell monitoring station',
  },
  {
    id: 'INCOK',
    code: 'INCOK',
    name: 'Kochi (Cochin) Port',
    country: 'India',
    basin: 'Arabian Sea',
    lat: 9.9676,
    lon: 76.2682,
    role: 'West Coast monsoon swell wave-energy comparison',
  },
  {
    id: 'INNML',
    code: 'INNML',
    name: 'New Mangalore Port',
    country: 'India',
    basin: 'Arabian Sea',
    lat: 12.9547,
    lon: 74.8047,
    role: 'Southwest monsoon high-wave benchmark',
  },
  {
    id: 'INMRM',
    code: 'INMRM',
    name: 'Mormugao Port (Goa)',
    country: 'India',
    basin: 'Arabian Sea',
    lat: 15.4089,
    lon: 73.8012,
    role: 'Arabian Sea coastal buoy reference station',
  },
  {
    id: 'INNSA',
    code: 'INNSA',
    name: 'JNPT (Nhava Sheva / Mumbai)',
    country: 'India',
    basin: 'Arabian Sea',
    lat: 18.9500,
    lon: 72.9500,
    role: 'Major western maritime shipping hub',
  },
  {
    id: 'LKCMB',
    code: 'LKCMB',
    name: 'Port of Colombo',
    country: 'Sri Lanka',
    basin: 'Indian Ocean',
    lat: 6.9528,
    lon: 79.8447,
    role: 'Indian Ocean open-swell gateway port',
  },
];
