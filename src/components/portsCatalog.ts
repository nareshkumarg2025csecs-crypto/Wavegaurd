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
    lon: 80.2966,
    role: 'Primary WAVEGUARD coastal testbed & deepwater harbor',
  },
  {
    id: 'INENR',
    code: 'INENR',
    name: 'Kamarajar (Ennore) Port',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 13.2615,
    lon: 80.3435,
    role: 'North Chennai breakwater wave-exposure corridor',
  },
  {
    id: 'INKAT',
    code: 'INKAT',
    name: 'Kattupalli Port',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 13.3065,
    lon: 80.3545,
    role: 'Adjacent offshore buoy trial zone',
  },
  {
    id: 'INPNY',
    code: 'INPNY',
    name: 'Puducherry Port',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 11.9261,
    lon: 79.8475,
    role: 'Coromandel coast littoral drift monitoring station',
  },
  {
    id: 'INNPT',
    code: 'INNPT',
    name: 'Nagapattinam Port',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 10.7618,
    lon: 79.8655,
    role: 'Southern Bay of Bengal storm-surge corridor',
  },
  {
    id: 'INTUT',
    code: 'INTUT',
    name: 'V.O.C. Tuticorin Port',
    country: 'India',
    basin: 'Indian Ocean',
    lat: 8.7486,
    lon: 78.2039,
    role: 'Gulf of Mannar wind-wave & swell energy test site',
  },
  {
    id: 'INVTZ',
    code: 'INVTZ',
    name: 'Visakhapatnam Port',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 17.6868,
    lon: 83.3051,
    role: 'Major East Coast cyclone-resilience monitoring port',
  },
  {
    id: 'INPRT',
    code: 'INPRT',
    name: 'Paradip Port',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 20.2647,
    lon: 86.6789,
    role: 'Northern Bay of Bengal high-surge offshore port',
  },
  {
    id: 'INHAL',
    code: 'INHAL',
    name: 'Haldia Dock Complex',
    country: 'India',
    basin: 'Bay of Bengal',
    lat: 22.0217,
    lon: 88.0672,
    role: 'Estuarine tidal-wave interaction reference',
  },
  {
    id: 'INIXZ',
    code: 'INIXZ',
    name: 'Port Blair (Andaman)',
    country: 'India',
    basin: 'Andaman Sea',
    lat: 11.6736,
    lon: 92.7521,
    role: 'Deep-ocean island swell monitoring station',
  },
  {
    id: 'INCOK',
    code: 'INCOK',
    name: 'Kochi (Cochin) Port',
    country: 'India',
    basin: 'Arabian Sea',
    lat: 9.9675,
    lon: 76.2711,
    role: 'West Coast monsoon swell wave-energy comparison',
  },
  {
    id: 'INNML',
    code: 'INNML',
    name: 'New Mangalore Port',
    country: 'India',
    basin: 'Arabian Sea',
    lat: 12.9275,
    lon: 74.8124,
    role: 'Southwest monsoon high-wave benchmark',
  },
  {
    id: 'INMRM',
    code: 'INMRM',
    name: 'Mormugao Port (Goa)',
    country: 'India',
    basin: 'Arabian Sea',
    lat: 15.4087,
    lon: 73.7995,
    role: 'Arabian Sea coastal buoy reference station',
  },
  {
    id: 'INNSA',
    code: 'INNSA',
    name: 'JNPT (Nhava Sheva / Mumbai)',
    country: 'India',
    basin: 'Arabian Sea',
    lat: 18.9499,
    lon: 72.9502,
    role: 'Major western maritime shipping hub',
  },
  {
    id: 'LKCMB',
    code: 'LKCMB',
    name: 'Port of Colombo',
    country: 'Sri Lanka',
    basin: 'Indian Ocean',
    lat: 6.9532,
    lon: 79.8428,
    role: 'Indian Ocean open-swell gateway port',
  },
];
