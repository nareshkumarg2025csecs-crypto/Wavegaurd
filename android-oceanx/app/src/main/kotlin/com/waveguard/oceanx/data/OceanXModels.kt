package com.waveguard.oceanx.data

/**
 * Published Seabased S2.7 specifications & component registry for the native
 * Android AR experience.
 *
 * Honesty rules:
 * - Exterior buoy, generator, and foundation dimensions match published
 *   Seabased S2.7 specs verbatim (https://seabased.com/the-technology).
 * - Internal stator coils, magnet translator, springs, and tether length/diameter
 *   are NOT publicly verified and are tagged [DataBasis.ILLUSTRATIVE_CUTAWAY].
 * - Power output numbers are clearly split between [DataBasis.THEORETICAL_CALC]
 *   (continuous 100 kW rating) and [DataBasis.SIMULATED] variable-wave visuals.
 */
enum class DataBasis(val label: String) {
    PUBLISHED_SPEC("PUBLISHED SPEC"),
    ILLUSTRATIVE_CUTAWAY("ILLUSTRATIVE CUTAWAY"),
    THEORETICAL_CALC("THEORETICAL CALC"),
    SIMULATED("SIMULATED"),
}

enum class InspectionMode(val label: String) {
    EXTERIOR("Exterior"),
    XRAY("X-Ray"),
    CUTAWAY("Cutaway"),
    EXPLODED("Exploded"),
}

enum class ScalePreset(val label: String, val factor: Float) {
    FULL_1_1("1:1", 1.0f),
    MODEL_1_5("1:5", 0.2f),
    MODEL_1_10("1:10", 0.1f),
    CUSTOM("Custom", 0.25f),
}

enum class ComponentId(
    val title: String,
    val basis: DataBasis,
    val dimensions: String,
    val role: String,
    val detail: String,
) {
    BUOY(
        title = "Yellow Open-Top Surface Buoy",
        basis = DataBasis.PUBLISHED_SPEC,
        dimensions = "6.1 m max width × 2.0 m height • 4.4 t",
        role = "Captures surface wave heave energy and transfers vertical force downward.",
        detail = "Safety-yellow open-top chamfered steel buoy with white corner fender pods, draped safety rope, A-frame telemetry/AIS mast, beacon strobe, and underside clevis shackle.",
    ),
    TETHER(
        title = "Mechanical Transmission Line",
        basis = DataBasis.ILLUSTRATIVE_CUTAWAY,
        dimensions = "Depth-dependent (site spec: 20–35 m)",
        role = "Connects the floating buoy mechanically to the submerged linear generator.",
        detail = "Vertical armored steel tether linking the buoy shackle to the generator top seal. Visual line diameter and length are illustrative.",
    ),
    GUIDE_COLLAR(
        title = "Black Bell-Mouth Guide Funnel",
        basis = DataBasis.PUBLISHED_SPEC,
        dimensions = "Flared conical entry atop flat SG33 head",
        role = "Guides vertical line entry cleanly into the submerged generator chamber.",
        detail = "Matte-black flared conical bell-mouth funnel with bolted steel mounting flange and external side sensor/hydraulic whip conduit matching the SG33 unit.",
    ),
    SHELL_FRONT(
        title = "Linear Generator Hull (Front Half)",
        basis = DataBasis.PUBLISHED_SPEC,
        dimensions = "8.3 m height • 1.3 m pipe Ø • 20 t total",
        role = "Seals and protects the internal generator against seawater pressure.",
        detail = "Industrial marine-white steel pressure cylinder with bolted stiffening rings. Split into front/rear half-shells for Cutaway and X-Ray inspection.",
    ),
    SHELL_REAR(
        title = "Linear Generator Hull (Rear Half)",
        basis = DataBasis.PUBLISHED_SPEC,
        dimensions = "8.3 m height • 1.3 m pipe Ø • 20 t total",
        role = "Rear structural pressure shell with flat-shouldered bolted top flange.",
        detail = "Remains opaque during Cutaway mode so users inspect internal components inside an accurate structural cross-section.",
    ),
    FINS(
        title = "Horizontal Circular Flange Fins",
        basis = DataBasis.PUBLISHED_SPEC,
        dimensions = "2.3 m max diameter • 1.3 m main pipe Ø",
        role = "Adds hydrodynamic stability, structural rigidity, and heat dissipation.",
        detail = "Four large horizontal circular annular flange discs stacked along the lower half of the SG33/S2.7 hull expanding diameter from 1.3 m to exactly 2.3 m, plus mid-height hoisting retainer ring.",
    ),
    STATOR(
        title = "Copper Stator Windings",
        basis = DataBasis.ILLUSTRATIVE_CUTAWAY,
        dimensions = "Fixed cylindrical coil stack inside 1.3 m hull",
        role = "Converts changing magnetic flux from the moving translator into AC power.",
        detail = "Conceptual reconstruction of concentric copper windings. Exact coil count, wire gauge, and electrical topology are unpublished.",
    ),
    TRANSLATOR(
        title = "Linear Translator & Magnets",
        basis = DataBasis.ILLUSTRATIVE_CUTAWAY,
        dimensions = "Reciprocates vertically on central guide rod",
        role = "Moves vertically inside the stator as ocean waves lift and release the buoy.",
        detail = "Illustrative dark octagonal core with permanent magnet poles. Exact magnet count and dimensions are not assumed.",
    ),
    SPRINGS(
        title = "Upper & Lower Damping Springs",
        basis = DataBasis.ILLUSTRATIVE_CUTAWAY,
        dimensions = "Axial end-stop chambers inside housing",
        role = "Provides restoring force and mechanical end-stop damping across wave cycles.",
        detail = "Illustrative red helical springs inspired by the reference cutaway; exact stiffness constants are not publicly published.",
    ),
    FOUNDATION(
        title = "Seabed Gravity Foundation",
        basis = DataBasis.PUBLISHED_SPEC,
        dimensions = "5.1 m × 4.1 m × 0.65 m concrete slab",
        role = "Anchors the submerged 20-tonne linear generator solidly to the seabed.",
        detail = "Heavy rectangular concrete gravity plate with lifting pad-eyes, circular steel pedestal collar, and 8 gusset brackets.",
    ),
    SUBSEA_CABLE(
        title = "Subsea Umbilical & Switchgear Hub",
        basis = DataBasis.ILLUSTRATIVE_CUTAWAY,
        dimensions = "Armored cable + tubular steel seabed hub",
        role = "Routes generated electrical power into the subsea switchgear/collection hub cage.",
        detail = "Chartreuse-yellow tubular steel A-frame switchgear cage with wet-mate connectors and armored seabed umbilical cables (this AR app does not generate real electricity).",
    ),
}

data class EnergyStep(val step: Int, val title: String, val summary: String)

val ENERGY_STEPS = listOf(
    EnergyStep(1, "Ocean Wave Motion", "Passing waves impart vertical heave energy to the surface."),
    EnergyStep(2, "Buoy Heave", "The 6.1 m yellow octagonal steel buoy rises and falls."),
    EnergyStep(3, "Mechanical Transfer", "The vertical tether transmits heave force into the top seal."),
    EnergyStep(4, "Linear Translation", "The magnetic translator strokes vertically inside the 8.3 m hull."),
    EnergyStep(5, "AC Induction", "Relative motion through copper coils induces electrical current."),
    EnergyStep(6, "Subsea Export", "Power travels through the seabed cable (simulated readout only)."),
)

data class ProposedFarmUnit(val id: String, val xM: Float, val zM: Float, val phaseOffsetRad: Float)

val PROPOSED_FARM_UNITS = listOf(
    ProposedFarmUnit("S2.7-B", -22f, -12f, 0.7f),
    ProposedFarmUnit("S2.7-C", 0f, -25f, 1.4f),
    ProposedFarmUnit("S2.7-D", 22f, -12f, 2.2f),
    ProposedFarmUnit("S2.7-E", -22f, 16f, 2.9f),
    ProposedFarmUnit("S2.7-F", 22f, 16f, 3.7f),
    ProposedFarmUnit("S2.7-G", 0f, 27f, 4.5f),
)

object S27Specs {
    const val RATED_POWER_KW = 100f
    const val MIN_OPERATING_WAVE_M = 0.3f
    const val MIN_WATER_DEPTH_M = 20.0f
    const val MAX_WATER_DEPTH_M = 35.0f
    const val DEFAULT_WATER_DEPTH_M = 20.0f
    const val GEN_TOP_Y_M = 8.95f
    const val TETHER_BOTTOM_Y_M = GEN_TOP_Y_M + 1.05f
    const val CONTINUOUS_1H_KWH = 100
    const val CONTINUOUS_24H_KWH = 2400
    const val CONTINUOUS_30D_KWH = 72000
    const val CONTINUOUS_365D_KWH = 876000
}
