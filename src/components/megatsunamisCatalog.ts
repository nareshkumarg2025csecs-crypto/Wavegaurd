/**
 * Top 7 Historical Megatsunamis by Recorded Wave / Run-Up Height
 * Sources: user-supplied historical reference (Wikipedia / USGS / NCEI records).
 * All wave animations are SIMULATED VISUALIZATIONS — not hydrodynamic reconstructions.
 */

export interface MegatsunamiEvent {
  id: string;
  rank: number;
  name: string;
  region: string;
  year: number;
  runUpM: number;
  runUpLabel: string;
  runUpFtLabel: string;
  lat: number;
  lon: number;
  /** Direction wave travels down the fjord / bay / lake (degrees clockwise from North) */
  headingDeg: number;
  /** Optimal Cesium camera altitude (meters) to frame the fjord/bay and advancing wave wall */
  cameraAltM: number;
  trigger: string;
  fatalitiesNote: string;
  /** Relative wave height multiplier for 3D simulation (normalized so 524.6 m towers overhead) */
  simScale: number;
  /** Bore travel speed factor (1.0 = baseline) */
  speedFactor: number;
  /** Theme accent + water color matched to real geography so waves gel with the satellite map */
  themeName: string;
  accentHex: string;
  waterRgba: [number, number, number, number];
  crestHex: string;
  fogHex: number;
  /** Approximate visual ocean/crest tint in normalized RGB (0..1) for Three.js water surface */
  waterBaseRgb: [number, number, number];
  waterCrestRgb: [number, number, number];
}

export const MEGATSUNAMIS: MegatsunamiEvent[] = [
  {
    id: 'lituya_1958',
    rank: 1,
    name: 'Lituya Bay',
    region: 'Alaska, USA',
    year: 1958,
    runUpM: 524.6,
    runUpLabel: '~520–524.6 m',
    runUpFtLabel: '1,720–1,721 ft',
    lat: 58.643,
    lon: -137.571,
    headingDeg: 235,
    cameraAltM: 28000,
    trigger: 'M7.8 earthquake triggered a massive rockslide into the fjord',
    fatalitiesNote: 'Historical megatsunami record run-up',
    simScale: 1.85,
    speedFactor: 1.28,
    themeName: 'Glacial Fjord',
    accentHex: '#38BDF8',
    waterRgba: [0.04, 0.21, 0.30, 0.42],
    crestHex: '#E0F7FF',
    fogHex: 0x1a3040,
    waterBaseRgb: [0.02, 0.14, 0.24],
    waterCrestRgb: [0.08, 0.48, 0.58],
  },
  {
    id: 'tracy_arm_2025',
    rank: 2,
    name: 'Tracy Arm',
    region: 'Alaska, USA',
    year: 2025,
    runUpM: 481,
    runUpLabel: '~481 m',
    runUpFtLabel: '1,578 ft',
    lat: 57.882,
    lon: -133.245,
    headingDeg: 260,
    cameraAltM: 32000,
    trigger: 'Landslide-triggered megatsunami into steep glacial inlet',
    fatalitiesNote: 'Not reported in reference',
    simScale: 1.72,
    speedFactor: 1.22,
    themeName: 'Arctic Granite Fjord',
    accentHex: '#2DD4BF',
    waterRgba: [0.03, 0.22, 0.28, 0.40],
    crestHex: '#CCFBF1',
    fogHex: 0x142c36,
    waterBaseRgb: [0.015, 0.15, 0.22],
    waterCrestRgb: [0.06, 0.50, 0.52],
  },
  {
    id: 'st_helens_1980',
    rank: 3,
    name: 'Mount St. Helens / Spirit Lake',
    region: 'Washington, USA',
    year: 1980,
    runUpM: 260,
    runUpLabel: '~260 m',
    runUpFtLabel: '853–860 ft',
    lat: 46.271,
    lon: -122.148,
    headingDeg: 15,
    cameraAltM: 20000,
    trigger: 'Volcanic eruption and massive north-slope collapse into Spirit Lake',
    fatalitiesNote: 'Part of 1980 eruption disaster',
    simScale: 1.42,
    speedFactor: 1.15,
    themeName: 'Volcanic Ash Lake',
    accentHex: '#F59E0B',
    waterRgba: [0.10, 0.13, 0.14, 0.44],
    crestHex: '#FEF3C7',
    fogHex: 0x26211e,
    waterBaseRgb: [0.05, 0.09, 0.11],
    waterCrestRgb: [0.28, 0.30, 0.28],
  },
  {
    id: 'vajont_1963',
    rank: 4,
    name: 'Vajont Dam',
    region: 'Italy',
    year: 1963,
    runUpM: 250,
    runUpLabel: '~235–250 m',
    runUpFtLabel: '771–820+ ft',
    lat: 46.268,
    lon: 12.332,
    headingDeg: 272,
    cameraAltM: 14000,
    trigger: 'Massive Monte Toc landslide overtopping reservoir dam',
    fatalitiesNote: 'Nearly 2,000 deaths',
    simScale: 1.38,
    speedFactor: 1.18,
    themeName: 'Alpine Reservoir Storm',
    accentHex: '#10B981',
    waterRgba: [0.04, 0.18, 0.18, 0.42],
    crestHex: '#D1FAE5',
    fogHex: 0x162928,
    waterBaseRgb: [0.02, 0.14, 0.16],
    waterCrestRgb: [0.08, 0.44, 0.40],
  },
  {
    id: 'taan_fiord_2015',
    rank: 5,
    name: 'Taan Fiord / Icy Bay',
    region: 'Alaska, USA',
    year: 2015,
    runUpM: 193,
    runUpLabel: '~184–193 m',
    runUpFtLabel: '603–633 ft',
    lat: 60.088,
    lon: -141.157,
    headingDeg: 198,
    cameraAltM: 28000,
    trigger: 'Rockslide into glacial fiord from steep valley wall',
    fatalitiesNote: 'No reported fatalities',
    simScale: 1.24,
    speedFactor: 1.08,
    themeName: 'Icy Bay Glacier',
    accentHex: '#60A5FA',
    waterRgba: [0.04, 0.19, 0.34, 0.38],
    crestHex: '#DBEAFE',
    fogHex: 0x182b42,
    waterBaseRgb: [0.02, 0.13, 0.28],
    waterCrestRgb: [0.10, 0.46, 0.62],
  },
  {
    id: 'ambon_1674',
    rank: 6,
    name: 'Ambon Island / Banda Sea',
    region: 'Indonesia',
    year: 1674,
    runUpM: 100,
    runUpLabel: 'Up to ~100 m',
    runUpFtLabel: '328–330 ft',
    lat: -3.625,
    lon: 128.18,
    headingDeg: 345,
    cameraAltM: 42000,
    trigger: 'Earthquake-triggered submarine/coastal landslide',
    fatalitiesNote: 'Over 2,000 deaths',
    simScale: 1.02,
    speedFactor: 1.0,
    themeName: 'Tropical Banda Sea',
    accentHex: '#00E5FF',
    waterRgba: [0.02, 0.22, 0.36, 0.36],
    crestHex: '#CFFAFE',
    fogHex: 0x0b2a3e,
    waterBaseRgb: [0.01, 0.14, 0.30],
    waterCrestRgb: [0.04, 0.56, 0.66],
  },
  {
    id: 'storfjorden_1731',
    rank: 7,
    name: 'Storfjorden',
    region: 'Stranda, Norway',
    year: 1731,
    runUpM: 100,
    runUpLabel: 'Up to ~100 m',
    runUpFtLabel: '330 ft',
    lat: 62.313,
    lon: 6.956,
    headingDeg: 18,
    cameraAltM: 28000,
    trigger: 'Landslide-generated fjord wave off Stranda',
    fatalitiesNote: '17 deaths',
    simScale: 1.0,
    speedFactor: 0.98,
    themeName: 'Nordic Fjord',
    accentHex: '#818CF8',
    waterRgba: [0.03, 0.12, 0.24, 0.40],
    crestHex: '#E0E7FF',
    fogHex: 0x111d30,
    waterBaseRgb: [0.015, 0.09, 0.22],
    waterCrestRgb: [0.08, 0.36, 0.52],
  },
];

export function getMegatsunamiById(id?: string | null): MegatsunamiEvent {
  return MEGATSUNAMIS.find((e) => e.id === id) ?? MEGATSUNAMIS[0];
}
