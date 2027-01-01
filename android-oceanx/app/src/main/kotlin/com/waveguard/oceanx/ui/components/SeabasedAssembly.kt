package com.waveguard.oceanx.ui.components

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.Color
import com.waveguard.oceanx.data.ComponentId
import com.waveguard.oceanx.data.InspectionMode
import com.waveguard.oceanx.data.PROPOSED_FARM_UNITS
import com.waveguard.oceanx.data.S27Specs
import io.github.sceneview.NodeScope
import io.github.sceneview.math.Position
import io.github.sceneview.math.Rotation
import io.github.sceneview.math.Scale
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin

/**
 * Shared modular Seabased S2.7 / SG33 3D assembly matched directly to the 3
 * real-world reference photos and exact published dimensions:
 *   - Surface buoy:        6.1 m max width × 2.0 m height (4.4 t)
 *   - Submerged generator: 8.3 m height × 1.3 m pipe Ø × 2.3 m max Ø incl. horizontal fins (20 t)
 *   - Foundation plate:    5.1 × 4.1 × 0.65 m resting directly on natural seabed
 *   - Water depth:         20–35 m (configurable live!)
 *   - Rated power:         100 kW
 */
@Composable
fun NodeScope.SeabasedS27Assembly(
    mode: InspectionMode,
    scaleFactor: Float,
    waterDepthM: Float,
    wavePhaseRad: Float,
    waveHeightM: Float,
    energyFlowOn: Boolean,
    showHotspots: Boolean,
    showFarm: Boolean,
    onSelectComponent: (ComponentId) -> Unit,
) {
    val isExploded = mode == InspectionMode.EXPLODED
    val isXray = mode == InspectionMode.XRAY
    val isCutaway = mode == InspectionMode.CUTAWAY

    val explodeT by animateFloatAsState(
        targetValue = if (isExploded) 1f else 0f,
        animationSpec = spring(stiffness = Spring.StiffnessLow),
        label = "explodeT",
    )

    val safeDepthM = waterDepthM.coerceIn(S27Specs.MIN_WATER_DEPTH_M, S27Specs.MAX_WATER_DEPTH_M)
    val buoyBaseY = safeDepthM - 0.85f

    val aboveMinWave = waveHeightM >= S27Specs.MIN_OPERATING_WAVE_M
    val heaveAmp = if (aboveMinWave) waveHeightM * 0.45f else waveHeightM * 0.2f
    val heaveM = (sin(wavePhaseRad) * heaveAmp + sin(wavePhaseRad * 1.9f + 0.6f) * heaveAmp * 0.14f)
    val maxTiltDeg = (waveHeightM * 2.5f).coerceAtMost(10f)
    val pitchDeg = cos(wavePhaseRad * 0.9f) * maxTiltDeg
    val rollDeg = sin(wavePhaseRad * 0.78f + 0.5f) * maxTiltDeg * 0.65f
    val translatorStrokeM = (heaveM / 1.85f).coerceIn(-1f, 1f) * 0.95f

    val buoyY = buoyBaseY + heaveM + explodeT * 4.2f
    val guideY = explodeT * 2.2f
    val tetherBotY = S27Specs.TETHER_BOTTOM_Y_M + guideY
    val tetherTopY = buoyY - 0.36f
    val tetherLen = max(0.5f, tetherTopY - tetherBotY)

    Node(scale = Scale(scaleFactor)) {
        // 0. Natural rippled sandy/silty seabed terrain directly under the foundation slab
        ModelNode(
            fileLocation = "models/s27_seabed_patch.glb",
            isVisible = !isExploded,
        )

        // 1. Concrete Gravity Foundation (5.1 × 4.1 × 0.65 m) seated flush on natural seabed
        ModelNode(
            fileLocation = "models/s27_foundation.glb",
            position = Position(y = -explodeT * 1.3f),
            onPartTap = { onSelectComponent(ComponentId.FOUNDATION) },
        ) {
            if (showHotspots || isExploded) {
                Hotspot(
                    position = Position(x = -2.2f, y = 0.65f, z = 1.9f),
                    text = "Foundation 5.1×4.1×0.65m",
                    onClick = { onSelectComponent(ComponentId.FOUNDATION) },
                )
            }
        }

        // 2. SG33 / S2.7 Cream Off-White Cylindrical Pressure Hull — Rear Half (8.3 m, 1.3 m Ø)
        ModelNode(
            fileLocation = if (isXray) "models/s27_shell_rear_xray.glb" else "models/s27_shell_rear.glb",
            position = Position(x = explodeT * 3.1f),
            onPartTap = { onSelectComponent(ComponentId.SHELL_REAR) },
        )

        // 3. SG33 / S2.7 Pressure Hull — Front Half (hidden cleanly during Cutaway!)
        ModelNode(
            fileLocation = if (isXray) "models/s27_shell_front_xray.glb" else "models/s27_shell_front.glb",
            position = Position(x = -explodeT * 3.1f),
            isVisible = !isCutaway,
            onPartTap = { onSelectComponent(ComponentId.SHELL_FRONT) },
        )

        // 4. Photo 1 SIGNATURE: 4 Horizontal Circular Annular Flange Fins (exact 2.3 m max Ø!)
        ModelNode(
            fileLocation = "models/s27_fins.glb",
            position = Position(x = explodeT * 4.8f),
            onPartTap = { onSelectComponent(ComponentId.FINS) },
        ) {
            if (showHotspots || isExploded) {
                Hotspot(
                    position = Position(x = 1.15f, y = 3.2f, z = 0f),
                    text = "SG33 • 8.3m • 2.3m Ø • 20t",
                    onClick = { onSelectComponent(ComponentId.FINS) },
                )
            }
        }

        // 5. Photo 1 Matte-Black Flared Bell-Mouth Guide Funnel + side conduit
        ModelNode(
            fileLocation = "models/s27_guide_collar.glb",
            position = Position(y = guideY),
            onPartTap = { onSelectComponent(ComponentId.GUIDE_COLLAR) },
        )

        // 6. Illustrative Internal Copper Stator Windings
        ModelNode(
            fileLocation = "models/s27_stator.glb",
            position = Position(z = explodeT * 2.5f),
            onPartTap = { onSelectComponent(ComponentId.STATOR) },
        ) {
            if (showHotspots || isExploded) {
                Hotspot(
                    position = Position(x = 0.6f, y = 4.2f, z = 0.6f),
                    text = "Stator Coils (Illustrative)",
                    onClick = { onSelectComponent(ComponentId.STATOR) },
                )
            }
        }

        // 7. Illustrative Internal Red Helical Damping Springs
        ModelNode(
            fileLocation = "models/s27_springs.glb",
            onPartTap = { onSelectComponent(ComponentId.SPRINGS) },
        )

        // 8. Illustrative Internal Moving Linear Translator & Magnet Strips
        ModelNode(
            fileLocation = "models/s27_translator.glb",
            position = Position(y = translatorStrokeM + explodeT * 1.1f),
            onPartTap = { onSelectComponent(ComponentId.TRANSLATOR) },
        ) {
            if (showHotspots || isExploded) {
                Hotspot(
                    position = Position(x = -0.45f, y = 4.0f, z = 0.45f),
                    text = "Translator (Illustrative)",
                    onClick = { onSelectComponent(ComponentId.TRANSLATOR) },
                )
            }
        }

        // 9. Armored Vertical Mechanical Tether (scales across exact 20–35 m water column!)
        ModelNode(
            fileLocation = "models/s27_tether.glb",
            position = Position(y = tetherBotY),
            scale = Scale(x = 1f, y = tetherLen, z = 1f),
            onPartTap = { onSelectComponent(ComponentId.TETHER) },
        ) {
            if (showHotspots || isExploded) {
                Hotspot(
                    position = Position(x = 0.35f, y = 0.5f, z = 0f),
                    text = "Tether • ${safeDepthM.toInt()}m depth",
                    onClick = { onSelectComponent(ComponentId.TETHER) },
                )
            }
        }

        // 10. Photo 2 Yellow Open-Top Buoy (exact 6.1 m max width × 2.0 m height, 4.4 t!)
        ModelNode(
            fileLocation = "models/s27_buoy.glb",
            position = Position(y = buoyY),
            rotation = Rotation(x = pitchDeg, z = rollDeg),
            onPartTap = { onSelectComponent(ComponentId.BUOY) },
        ) {
            if (showHotspots || isExploded) {
                Hotspot(
                    position = Position(x = 0f, y = 2.6f, z = 2.4f),
                    text = "Buoy 6.1×2.0m • 4.4t",
                    onClick = { onSelectComponent(ComponentId.BUOY) },
                )
            }
        }

        // 11. Chartreuse-Yellow Subsea Umbilical Cable
        ModelNode(
            fileLocation = "models/s27_cable.glb",
            onPartTap = { onSelectComponent(ComponentId.SUBSEA_CABLE) },
        )

        // 12. Photo 3 Chartreuse-Yellow Tubular Subsea Switchgear / Collection Hub Cage
        ModelNode(
            fileLocation = "models/s27_subsea_hub.glb",
            position = Position(x = 9.0f, y = 0f, z = 2.0f),
            onPartTap = { onSelectComponent(ComponentId.SUBSEA_CABLE) },
        ) {
            if (showHotspots || showFarm) {
                Hotspot(
                    position = Position(x = 0f, y = 2.4f, z = 0f),
                    text = "Subsea Switchgear Hub",
                    onClick = { onSelectComponent(ComponentId.SUBSEA_CABLE) },
                )
            }
        }

        // 13. Subtle Translucent Waterline Surface Disc at true 20–35 m water level
        ModelNode(
            fileLocation = "models/s27_waterline.glb",
            position = Position(y = safeDepthM + heaveM * 0.25f),
            isVisible = !isXray && !showFarm,
        )

        // 14. Animated Energy Conversion Flow Pulses (conceptual visualization)
        if (energyFlowOn && aboveMinWave) {
            val u = ((wavePhaseRad / (2f * PI.toFloat())) % 1f + 1f) % 1f
            // Mechanical energy pulse descending the tension tether
            SphereNode(
                radius = 0.24f,
                color = Color(0xFFEAB308),
                position = Position(y = tetherTopY - tetherLen * u),
            )
            // Electromagnetic flux pulses wrapping stator coils
            for (k in 0..2) {
                val p = (u + k * 0.33f) % 1f
                SphereNode(
                    radius = 0.17f + 0.05f * sin(p * PI.toFloat()),
                    color = Color(0xFF00E5FF),
                    position = Position(
                        x = cos(p * 2f * PI.toFloat() + k) * 0.98f,
                        y = 2.6f + p * 3.8f,
                        z = sin(p * 2f * PI.toFloat() + k) * 0.98f,
                    ),
                )
            }
            // Electrical pulses flowing into the Photo 3 subsea switchgear hub
            for (i in 0..2) {
                val c = (u + i * 0.33f) % 1f
                SphereNode(
                    radius = 0.23f,
                    color = Color(0xFF2DD4BF),
                    position = Position(
                        x = 0.8f + c * 7.8f,
                        y = if (c < 0.25f) 1.35f - c * 4.2f else 0.26f,
                        z = c * 1.95f,
                    ),
                )
            }
        }

        // 15. Optional Proposed Offshore Energy Farm (7 total SG33/S2.7 units)
        if (showFarm) {
            for (unit in PROPOSED_FARM_UNITS) {
                val uHeave = sin(wavePhaseRad + unit.phaseOffsetRad) * heaveAmp * 0.8f
                ModelNode(
                    fileLocation = "models/seabased_s27_unit.glb",
                    position = Position(x = unit.xM, y = uHeave * 0.18f, z = unit.zM),
                    onPartTap = { onSelectComponent(ComponentId.BUOY) },
                ) {
                    if (showHotspots) {
                        Hotspot(
                            position = Position(x = 0f, y = 22.0f, z = 0f),
                            text = "${unit.id} (Proposed)",
                            onClick = { onSelectComponent(ComponentId.BUOY) },
                        )
                    }
                }
            }
        }
    }
}
