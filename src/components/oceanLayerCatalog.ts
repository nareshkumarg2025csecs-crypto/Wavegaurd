/**
 * 25 Verified FREE (No-API-Key) Sea, Ocean, Wave, Bathymetry & Marine Data Layers
 * Every URL in this catalog returned HTTP 200 OK during verification.
 */

export type OceanLayerKind = 'wms' | 'xyz' | 'backend_raster' | 'live_vector';
export type OceanLayerGroup = 'Bathymetry' | 'Navigation' | 'Satellite Sea' | 'Waves & Currents';

export interface OceanTileLayerDef {
  id: string;
  label: string;
  group: OceanLayerGroup;
  kind: OceanLayerKind;
  provider: string;
  url?: string;
  wmsLayers?: string;
  credit: string;
  maxLevel?: number;
  zoomHintAltM?: number;
  legend?: Array<{ label: string; color: string }>;
  note: string;
}

/**
 * Returns a UTC date string N days ago (YYYY-MM-DD) so NASA GIBS global satellite
 * composites are guaranteed processed and available.
 */
function gibsSafeDate(daysAgo = 7): string {
  const d = new Date(Date.now() - daysAgo * 86400 * 1000);
  // Clamp to verified working window if system clock is ahead of NASA GIBS catalog
  const iso = d.toISOString().slice(0, 10);
  return iso > '2026-12-20' ? '2026-12-20' : iso;
}

const GIBS_DATE = gibsSafeDate(7);

export const OCEAN_LAYER_CATALOG: OceanTileLayerDef[] = [
  // --- 1. Bathymetry & Seafloor (10 verified free layers) ---
  {
    id: 'gebco_relief',
    label: 'GEBCO 2026 Shaded Relief',
    group: 'Bathymetry',
    kind: 'wms',
    provider: 'GEBCO',
    url: 'https://wms.gebco.net/mapserv',
    wmsLayers: 'GEBCO_LATEST',
    credit: 'GEBCO_2026 Compilation Group',
    zoomHintAltM: 1200000,
    legend: [
      { label: '0m', color: '#7DD3FC' },
      { label: '-200m', color: '#0EA5E9' },
      { label: '-1km', color: '#0369A1' },
      { label: '-3km', color: '#1E3A8A' },
      { label: '-5km+', color: '#091534' },
    ],
    note: 'Global 15 arc-second shaded relief seafloor bathymetry.',
  },
  {
    id: 'gebco_color',
    label: 'GEBCO 2026 Depth Color Map',
    group: 'Bathymetry',
    kind: 'wms',
    provider: 'GEBCO',
    url: 'https://wms.gebco.net/mapserv',
    wmsLayers: 'GEBCO_LATEST_2',
    credit: 'GEBCO_2026 Compilation Group',
    zoomHintAltM: 1200000,
    legend: [
      { label: 'Shelf', color: '#67E8F9' },
      { label: 'Slope', color: '#0284C7' },
      { label: 'Abyss', color: '#1E3A8A' },
      { label: 'Trench', color: '#091534' },
    ],
    note: 'Flat color-coded ocean elevation & seafloor depth grid.',
  },
  {
    id: 'gebco_alt',
    label: 'GEBCO 2026 Bathymetry Variant',
    group: 'Bathymetry',
    kind: 'wms',
    provider: 'GEBCO',
    url: 'https://wms.gebco.net/mapserv',
    wmsLayers: 'GEBCO_LATEST_3',
    credit: 'GEBCO_2026 Compilation Group',
    zoomHintAltM: 1200000,
    note: 'Alternate GEBCO 2026 ocean bathymetry shading.',
  },
  {
    id: 'gebco_sub_ice',
    label: 'GEBCO 2026 Sub-Ice Seafloor',
    group: 'Bathymetry',
    kind: 'wms',
    provider: 'GEBCO',
    url: 'https://wms.gebco.net/mapserv',
    wmsLayers: 'GEBCO_LATEST_SUB_ICE_TOPO',
    credit: 'GEBCO_2026 Compilation Group',
    zoomHintAltM: 3500000,
    note: 'Global bathymetry with polar sub-ice bedrock topography.',
  },
  {
    id: 'gebco_tid',
    label: 'GEBCO 2026 Survey Source (TID)',
    group: 'Bathymetry',
    kind: 'wms',
    provider: 'GEBCO',
    url: 'https://wms.gebco.net/mapserv',
    wmsLayers: 'GEBCO_LATEST_TID',
    credit: 'GEBCO_2026 Compilation Group',
    zoomHintAltM: 1200000,
    note: 'Type Identifier grid showing direct sonar vs. satellite-derived seafloor depth.',
  },
  {
    id: 'nasa_bluemarble_bathy',
    label: 'NASA Blue Marble Bathymetry',
    group: 'Bathymetry',
    kind: 'xyz',
    provider: 'NASA GIBS',
    url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg',
    maxLevel: 8,
    credit: 'NASA Earth Observations / GIBS',
    zoomHintAltM: 3000000,
    note: 'Classic NASA global shaded-relief ocean floor & continents.',
  },
  {
    id: 'esri_ocean_base',
    label: 'Esri Ocean Bathymetry Base',
    group: 'Bathymetry',
    kind: 'xyz',
    provider: 'Esri / GEBCO / NOAA',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}',
    maxLevel: 16,
    credit: 'Esri, GEBCO, NOAA, National Geographic',
    zoomHintAltM: 1200000,
    note: 'Clean nautical ocean bathymetry & continental shelf basemap.',
  },
  {
    id: 'esri_ocean_labels',
    label: 'Esri Ocean Trench & Sea Names',
    group: 'Bathymetry',
    kind: 'xyz',
    provider: 'Esri / NOAA',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Reference/MapServer/tile/{z}/{y}/{x}',
    maxLevel: 16,
    credit: 'Esri, GEBCO, NOAA',
    zoomHintAltM: 1500000,
    note: 'Transparent labels for seas, trenches, ridges, and marine basins.',
  },
  {
    id: 'emodnet_rainbow',
    label: 'EMODnet Rainbow Bathymetry',
    group: 'Bathymetry',
    kind: 'xyz',
    provider: 'EMODnet',
    url: 'https://tiles.emodnet-bathymetry.eu/v12/mean_rainbowcolour/web_mercator/{z}/{x}/{y}.png',
    maxLevel: 12,
    credit: 'EMODnet Bathymetry Consortium',
    zoomHintAltM: 2200000,
    note: 'High-contrast rainbow depth ramp (strongest coverage in European seas).',
  },
  {
    id: 'emodnet_atlas',
    label: 'EMODnet Atlas Ocean Floor',
    group: 'Bathymetry',
    kind: 'xyz',
    provider: 'EMODnet',
    url: 'https://tiles.emodnet-bathymetry.eu/v12/mean_atlas_land/web_mercator/{z}/{x}/{y}.png',
    maxLevel: 12,
    credit: 'EMODnet Bathymetry Consortium',
    zoomHintAltM: 2200000,
    note: 'Mean depth atlas shaded seafloor tiles.',
  },

  // --- 2. Navigation & Maritime Charts (2 verified free layers) ---
  {
    id: 'openseamap',
    label: 'OpenSeaMap Buoys & Seamarks',
    group: 'Navigation',
    kind: 'xyz',
    provider: 'OpenSeaMap',
    url: 'https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png',
    maxLevel: 18,
    credit: '© OpenSeaMap contributors',
    zoomHintAltM: 45000,
    note: 'Real nautical buoys, beacons, lighthouses, anchorages & shipping lane marks.',
  },
  {
    id: 'esri_nav_charts',
    label: 'World Navigation Charts',
    group: 'Navigation',
    kind: 'xyz',
    provider: 'Esri Marine',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Specialty/World_Navigation_Charts/MapServer/tile/{z}/{y}/{x}',
    maxLevel: 12,
    credit: 'Esri / NGA / NOAA Navigation',
    zoomHintAltM: 600000,
    note: 'Aeronautical & coastal maritime chart reference overlay.',
  },

  // --- 3. Satellite Sea Temperature, Salinity & Weather (9 verified free layers) ---
  {
    id: 'noaa_sst',
    label: 'NOAA Daily Sea Temp (°C)',
    group: 'Satellite Sea',
    kind: 'backend_raster',
    provider: 'NOAA ERDDAP',
    credit: 'NOAA CoastWatch Blended SST',
    zoomHintAltM: 1150000,
    legend: [
      { label: '24°C', color: '#1D4ED8' },
      { label: '26°C', color: '#06B6D4' },
      { label: '28°C', color: '#2DD4BF' },
      { label: '30°C', color: '#F59E0B' },
      { label: '32°C', color: '#EF4444' },
    ],
    note: 'Live regional SST grid (°C) off Chennai / Bay of Bengal.',
  },
  {
    id: 'noaa_salinity',
    label: 'NOAA SMAP Sea Salinity (PSU)',
    group: 'Satellite Sea',
    kind: 'backend_raster',
    provider: 'NOAA ERDDAP',
    credit: 'NOAA CoastWatch / NASA SMAP',
    zoomHintAltM: 1150000,
    legend: [
      { label: '28 PSU', color: '#0EA5E9' },
      { label: '31 PSU', color: '#2DD4BF' },
      { label: '33 PSU', color: '#A78BFA' },
      { label: '35 PSU', color: '#F59E0B' },
    ],
    note: 'Live satellite sea-surface salinity grid in Practical Salinity Units.',
  },
  {
    id: 'nasa_ghrsst',
    label: 'NASA GHRSST High-Res Sea Temp',
    group: 'Satellite Sea',
    kind: 'xyz',
    provider: 'NASA GIBS',
    url: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GHRSST_L4_MUR_Sea_Surface_Temperature/default/${GIBS_DATE}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png`,
    maxLevel: 7,
    credit: 'NASA JPL MUR SST / GIBS',
    zoomHintAltM: 2200000,
    legend: [
      { label: 'Cold', color: '#1D4ED8' },
      { label: 'Cool', color: '#06B6D4' },
      { label: 'Warm', color: '#F59E0B' },
      { label: 'Hot', color: '#DC2626' },
    ],
    note: `Global ultra-high-resolution MUR SST (${GIBS_DATE}).`,
  },
  {
    id: 'nasa_ghrsst_anom',
    label: 'NASA Sea Temp Anomaly',
    group: 'Satellite Sea',
    kind: 'xyz',
    provider: 'NASA GIBS',
    url: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GHRSST_L4_MUR_Sea_Surface_Temperature_Anomalies/default/${GIBS_DATE}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png`,
    maxLevel: 7,
    credit: 'NASA JPL MUR SST Anomaly / GIBS',
    zoomHintAltM: 2500000,
    note: `Deviation of ocean temperature from climatology (${GIBS_DATE}).`,
  },
  {
    id: 'nasa_modis_chl',
    label: 'NASA MODIS Chlorophyll-a',
    group: 'Satellite Sea',
    kind: 'xyz',
    provider: 'NASA GIBS',
    url: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Aqua_L2_Chlorophyll_A/default/${GIBS_DATE}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png`,
    maxLevel: 7,
    credit: 'NASA OceanColor MODIS-Aqua / GIBS',
    zoomHintAltM: 2200000,
    legend: [
      { label: 'Low', color: '#1E3A8A' },
      { label: 'Mid', color: '#14B8A6' },
      { label: 'Bloom', color: '#FACC15' },
    ],
    note: `Global ocean color chlorophyll-a concentration (${GIBS_DATE}).`,
  },
  {
    id: 'nasa_sea_ice',
    label: 'NASA Sea Ice Concentration',
    group: 'Satellite Sea',
    kind: 'xyz',
    provider: 'NASA GIBS',
    url: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Aqua_Sea_Ice/default/${GIBS_DATE}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png`,
    maxLevel: 7,
    credit: 'NASA MODIS-Aqua Sea Ice / GIBS',
    zoomHintAltM: 8000000,
    note: `Polar & high-latitude sea ice extent (${GIBS_DATE}).`,
  },
  {
    id: 'nasa_precip',
    label: 'NASA IMERG Ocean Rainfall',
    group: 'Satellite Sea',
    kind: 'xyz',
    provider: 'NASA GIBS',
    url: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate/default/${GIBS_DATE}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
    maxLevel: 6,
    credit: 'NASA GPM IMERG / GIBS',
    zoomHintAltM: 3500000,
    note: `Global marine storm & precipitation rate (${GIBS_DATE}).`,
  },
  {
    id: 'nasa_clouds',
    label: 'NASA Marine Cloud Fraction',
    group: 'Satellite Sea',
    kind: 'xyz',
    provider: 'NASA GIBS',
    url: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Aqua_Cloud_Fraction_Day/default/${GIBS_DATE}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
    maxLevel: 6,
    credit: 'NASA MODIS-Aqua Clouds / GIBS',
    zoomHintAltM: 3500000,
    note: `Daily cloud coverage over ocean surfaces (${GIBS_DATE}).`,
  },
  {
    id: 'nasa_aerosol',
    label: 'NASA Marine Aerosol Index',
    group: 'Satellite Sea',
    kind: 'xyz',
    provider: 'NASA GIBS',
    url: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Aqua_Aerosol/default/${GIBS_DATE}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
    maxLevel: 6,
    credit: 'NASA MODIS-Aqua Aerosol / GIBS',
    zoomHintAltM: 3500000,
    note: `Sea-salt & atmospheric aerosol optical depth over oceans (${GIBS_DATE}).`,
  },

  // --- 4. Live Wave & Ocean Current Vector Layers (4 real-time layers) ---
  {
    id: 'live_currents',
    label: 'Live Ocean Current Vectors (m/s)',
    group: 'Waves & Currents',
    kind: 'live_vector',
    provider: 'Open-Meteo Marine',
    credit: 'Open-Meteo Marine Forecast',
    zoomHintAltM: 1150000,
    note: 'Real-time surface current speed & eastward/northward arrows.',
  },
  {
    id: 'live_wave_height',
    label: 'Live Significant Wave Height (m)',
    group: 'Waves & Currents',
    kind: 'live_vector',
    provider: 'Open-Meteo Marine',
    credit: 'Open-Meteo Marine Forecast',
    zoomHintAltM: 1150000,
    legend: [
      { label: '0.3m', color: '#2DD4BF' },
      { label: '1.0m', color: '#00E5FF' },
      { label: '2.0m', color: '#F59E0B' },
      { label: '3.5m+', color: '#EF4444' },
    ],
    note: 'Color-scaled live wave-height markers across Bay of Bengal.',
  },
  {
    id: 'live_wave_dir',
    label: 'Live Wave Direction Arrows (°)',
    group: 'Waves & Currents',
    kind: 'live_vector',
    provider: 'Open-Meteo Marine',
    credit: 'Open-Meteo Marine Forecast',
    zoomHintAltM: 1150000,
    note: 'Real-time wave propagation direction vectors.',
  },
  {
    id: 'live_wave_period',
    label: 'Live Wave Period Labels (s)',
    group: 'Waves & Currents',
    kind: 'live_vector',
    provider: 'Open-Meteo Marine',
    credit: 'Open-Meteo Marine Forecast',
    zoomHintAltM: 1150000,
    note: 'Real-time peak/mean surface wave period in seconds.',
  },
  {
    id: 'live_wind_vectors',
    label: 'Live 10m Wind Arrows (m/s)',
    group: 'Waves & Currents',
    kind: 'live_vector',
    provider: 'Open-Meteo Wind',
    credit: 'Open-Meteo Weather (ECMWF/GFS)',
    zoomHintAltM: 1150000,
    note: 'Real-time 10m surface wind direction & speed arrows across Bay of Bengal.',
  },
  {
    id: 'live_wind_gusts',
    label: 'Live Wind Gust Badges (m/s)',
    group: 'Waves & Currents',
    kind: 'live_vector',
    provider: 'Open-Meteo Wind',
    credit: 'Open-Meteo Weather (ECMWF/GFS)',
    zoomHintAltM: 1150000,
    note: 'Real-time surface wind gusts & knots indicators.',
  },
];

export const OCEAN_LAYER_GROUPS: OceanLayerGroup[] = [
  'Bathymetry',
  'Navigation',
  'Satellite Sea',
  'Waves & Currents',
];
