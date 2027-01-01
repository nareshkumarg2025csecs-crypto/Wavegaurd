/**
 * Published engineering specifications & component catalog for the
 * Seabased S2.7 Wave Energy Converter (Seabased, Sweden).
 * Reference: https://seabased.com/the-technology
 *
 * Strict engineering honesty:
 * - Published exterior dimensions & masses are preserved verbatim below.
 * - Exact internal magnet count, coil dimensions, tether length, and tolerances
 *   are NOT publicly verified by the manufacturer and are explicitly tagged as
 *   `ILLUSTRATIVE_CUTAWAY` in both code and UI.
 */

export type DataBasis = 'MANUFACTURER_SPEC' | 'ILLUSTRATIVE_CUTAWAY' | 'THEORETICAL_CALC' | 'SIMULATED';

export type InspectionMode =
  | 'complete'
  | 'cutaway'
  | 'component'
  | 'exploded'
  | 'underwater';

export type ArScalePreset = '1:1' | '1:5' | '1:10' | 'free';

export type ComponentKey =
  | 'buoy'
  | 'tether'
  | 'guide_collar'
  | 'housing'
  | 'translator'
  | 'stator'
  | 'springs'
  | 'foundation'
  | 'subsea_cable';

export interface ComponentMeta {
  key: ComponentKey;
  name: string;
  basis: DataBasis;
  dimensions: string;
  role: string;
  detail: string;
}

export const SEABASED_S27_SPECS = {
  machine: 'Seabased S2.7',
  manufacturer: 'Seabased (Sweden)',
  referenceUrl: 'https://seabased.com/the-technology',
  ratedPowerKw: 100,
  waterDepthMinM: 20,
  waterDepthMaxM: 35,
  defaultDepthM: 22,
  minWaveHeightM: 0.3,
  buoy: {
    heightM: 2.0,
    maxWidthM: 6.1,
    weightTonnes: 4.4,
    shape: 'Octagonal steel float with open recessed central deck well',
  },
  generator: {
    heightM: 8.3,
    pipeDiameterM: 1.3,
    maxDiameterWithFinsM: 2.3,
    weightTonnes: 20.0,
    shape: 'Submerged vertical cylindrical steel housing with 4 radial cooling/structural fins & top funnel guide',
  },
  foundation: {
    lengthM: 5.1,
    widthM: 4.1,
    heightM: 0.65,
    shape: 'Rectangular concrete gravity foundation plate resting on seabed',
  },
  ratedEnergyContinuousKwh: {
    hour1: 100,
    hours24: 2400,
    days30: 72000,
    days365: 876000,
  },
} as const;

export const SCALE_FACTORS: Record<Exclude<ArScalePreset, 'free'>, number> = {
  '1:1': 1.0,
  '1:5': 0.2,
  '1:10': 0.1,
};

export const COMPONENT_CATALOG: Record<ComponentKey, ComponentMeta> = {
  buoy: {
    key: 'buoy',
    name: 'Octagonal Steel Surface Buoy',
    basis: 'MANUFACTURER_SPEC',
    dimensions: '6.1 m max width × 2.0 m height • 4.4 t',
    role: 'Captures surface wave heave energy and transfers vertical force downward.',
    detail: 'Marine-yellow 8-sided steel float with beveled hull, hollow inner structural bay, and radial bracing bulkheads matching the S2.7 architecture.',
  },
  tether: {
    key: 'tether',
    name: 'Mechanical Transmission Line (Tether)',
    basis: 'ILLUSTRATIVE_CUTAWAY',
    dimensions: 'Length depends on site water depth (20–35 m)',
    role: 'Links the floating buoy mechanically to the submerged linear generator translator.',
    detail: 'Separates the floating buoy from the seabed generator. Exact manufacturer line diameter, material, and termination tolerances are not assumed.',
  },
  guide_collar: {
    key: 'guide_collar',
    name: 'Top Funnel Guide / Seal Entry',
    basis: 'ILLUSTRATIVE_CUTAWAY',
    dimensions: 'Conical green guide mounted atop generator dome',
    role: 'Guides vertical line entry cleanly into the linear generator chamber.',
    detail: 'Visual reconstruction based on the S2.7 reference cutaway showing the green funnel-shaped entry guide above the white conical cap.',
  },
  housing: {
    key: 'housing',
    name: 'Submerged Linear Generator Housing',
    basis: 'MANUFACTURER_SPEC',
    dimensions: '8.3 m height • 1.3 m pipe Ø • 2.3 m Ø w/ fins • 20 t',
    role: 'Protects the internal linear generator assembly against pressure and seawater.',
    detail: 'White marine-coated vertical cylinder with 4 radial structural/cooling fins extending diameter from 1.3 m to 2.3 m and bolted base flange.',
  },
  translator: {
    key: 'translator',
    name: 'Linear Translator & Magnet Assembly',
    basis: 'ILLUSTRATIVE_CUTAWAY',
    dimensions: 'Moves vertically along central guide shaft',
    role: 'Reciprocating magnetic core driven upward by wave-lifted buoy motion.',
    detail: 'Dark octagonal slotted core with illustrative permanent-magnet poles. Exact magnet count and dimensions are not publicly published.',
  },
  stator: {
    key: 'stator',
    name: 'Copper Stator Windings',
    basis: 'ILLUSTRATIVE_CUTAWAY',
    dimensions: 'Fixed cylindrical coil stack surrounding translator',
    role: 'Converts changing magnetic flux into alternating-current (AC) electricity.',
    detail: 'Illustrative cutaway showing concentric copper winding rings inside the 1.3 m outer generator pipe.',
  },
  springs: {
    key: 'springs',
    name: 'Upper Retraction & End-Stop Springs',
    basis: 'ILLUSTRATIVE_CUTAWAY',
    dimensions: 'Upper & lower axial chambers inside housing',
    role: 'Provides restoring force and mechanical end-stop damping across wave cycles.',
    detail: 'Red helical damping/retraction springs reconstructed from the reference cutaway (exact spring stiffness is unpublished).',
  },
  foundation: {
    key: 'foundation',
    name: 'Seabed Gravity Foundation Plate',
    basis: 'MANUFACTURER_SPEC',
    dimensions: '5.1 m × 4.1 m × 0.65 m',
    role: 'Anchors the submerged 20-tonne linear generator solidly to the ocean floor.',
    detail: 'Heavy rectangular concrete slab resting directly on the seabed. Exact foundation mix and anchor bolt specs are not invented.',
  },
  subsea_cable: {
    key: 'subsea_cable',
    name: 'Subsea Electrical Output Connection',
    basis: 'ILLUSTRATIVE_CUTAWAY',
    dimensions: 'Armored export cable leaving generator base',
    role: 'Routes generated electrical power toward the subsea collection hub / shore.',
    detail: 'Animated glowing pulses visualize conceptual electrical power flow when wave motion activates the generator (does not produce real electricity).',
  },
};

export const ENERGY_CONVERSION_STEPS = [
  { step: 1, title: 'Wave Motion', text: 'Ocean waves lift the 6.1 m yellow octagonal buoy vertically.' },
  { step: 2, title: 'Mechanical Transfer', text: 'The tensioned line pulls straight through the green guide collar.' },
  { step: 3, title: 'Linear Translation', text: 'The internal translator slides vertically inside the 8.3 m housing.' },
  { step: 4, title: 'Electromagnetic Induction', text: 'Relative motion between translator magnets & stator coils induces AC.' },
  { step: 5, title: 'Electrical Output', text: 'Generated power exits via the subsea cable toward collection infrastructure.' },
  { step: 6, title: 'Power Monitoring', text: 'Simulated instantaneous output (clearly separated from rated 100 kW continuous calc).' },
] as const;
