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
import io.github.sceneview.math.Position
import io.github.sceneview.math.Rotation
import io.github.sceneview.math.Scale
import io.github.sceneview.math.Size
import io.github.sceneview.NodeScope
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin

/**
 * Shared modular Seabased S2.7 3D assembly used identically inside both the
 * native ARCore [io.github.sceneview.ar.ARSceneView] anchor and the honest
 * non-AR 3D fallback [io.github.sceneview.SceneView].
 *
 * All .glb files are bundled directly inside app/src/main/assets/models/ —
 * zero internet access or manual GLB downloads are required.
 */
@Composable
fun NodeScope.SeabasedS27Assembly(
    mode: InspectionMode,
    scaleFactor: Float,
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

    // Smooth animated explosion offsets so users clearly see assembly order
    val explodeT by animateFloatAsState(
        targetValue = if (isExploded) 1f else 0f,
        animationSpec = spring(stiffness = Spring.StiffnessLow),
        label = "explodeT",
    )

    // Synchronized wave motion (respects published 0.3 m minimum operating wave height)
    val aboveMinWave = waveHeightM >= S27Specs.MIN_OPERATING_WAVE_M
    val heaveAmp = if (aboveMinWave) waveHeightM * 0.45f else waveHeightM * 0.2f
    val heaveM = (sin(wavePhaseRad) * heaveAmp + sin(wavePhaseRad * 1.9f + 0.6f) * heaveAmp * 0.14f)
    val maxTiltDeg = (waveHeightM * 2.5f).coerceAtMost(10f)
    val pitchDeg = cos(wavePhaseRad * 0.9f) * maxTiltDeg
    val rollDeg = sin(wavePhaseRad * 0.78f + 0.5f) * maxTiltDeg * 0.65f
    val translatorStrokeM = (heaveM / 1.85f).coerceIn(-1f, 1f) * 0.95f

    val buoyY = S27Specs.BUOY_BASE_Y_M + heaveM + explodeT * 4.2f
    val guideY = explodeT * 2.2f
    val tetherBotY = S27Specs.TETHER_BOTTOM_Y_M + guideY
    val tetherTopY = buoyY - 0.34f
    val tetherLen = max(0.5f, tetherTopY - tetherBotY)

    Node(scale = Scale(scaleFactor)) {
        // 1. Concrete Gravity Foundation (5.1 × 4.1 × 0.65 m) flush at y = 0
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

        // 2. Submerged Linear Generator Pressure Shell — Rear Half
        ModelNode(
            fileLocation = if (isXray) "models/s27_shell_rear_xray.glb" else "models/s27_shell_rear.glb",
            position = Position(x = explodeT * 3.1f),
            onPartTap = { onSelectComponent(ComponentId.SHELL_REAR) },
        )

        // 3. Submerged Linear Generator Pressure Shell — Front Half (hidden during Cutaway!)
        ModelNode(
            fileLocation = if (isXray) "models/s27_shell_front_xray.glb" else "models/s27_shell_front.glb",
            position = Position(x = -explodeT * 3.1f),
            isVisible = !isCutaway,
            onPartTap = { onSelectComponent(ComponentId.SHELL_FRONT) },
        )

        // 4. Squared-off Industrial Cooling / Guide Fins (exact 2.3 m max Ø)
        ModelNode(
            fileLocation = "models/s27_fins.glb",
            position = Position(x = explodeT * 5.0f),
            onPartTap = { onSelectComponent(ComponentId.FINS) },
        ) {
            if (showHotspots || isExploded) {
                Hotspot(
                    position = Position(x = 1.15f, y = 5.2f, z = 0f),
                    text = "Generator 8.3m • 2.3m Ø w/ fins",
                    onClick = { onSelectComponent(ComponentId.FINS) },
                )
            }
        }

        // 5. Compact Green Elastomer Guide / Seal Collar (S2.7 reference)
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

        // 9. Armored Vertical Mechanical Tether (scales dynamically with wave heave!)
        ModelNode(
            fileLocation = "models/s27_tether.glb",
            position = Position(y = tetherBotY),
            scale = Scale(x = 1f, y = tetherLen, z = 1f),
            onPartTap = { onSelectComponent(ComponentId.TETHER) },
        ) {
            if (showHotspots || isExploded) {
                Hotspot(
                    position = Position(x = 0.35f, y = 0.5f, z = 0f),
                    text = "Mechanical Tether",
                    onClick = { onSelectComponent(ComponentId.TETHER) },
                )
            }
        }

        // 10. Broad Marine-Yellow Octagonal Floating Buoy (6.1 m × 2.0 m, 4.4 t)
        ModelNode(
            fileLocation = "models/s27_buoy.glb",
            position = Position(y = buoyY),
            rotation = Rotation(x = pitchDeg, z = rollDeg),
            onPartTap = { onSelectComponent(ComponentId.BUOY) },
        ) {
            if (showHotspots || isExploded) {
                Hotspot(
                    position = Position(x = 0f, y = 2.3f, z = 2.2f),
                    text = "Buoy 6.1×2.0m • 4.4t",
                    onClick = { onSelectComponent(ComponentId.BUOY) },
                )
            }
        }

        // 11. Armored Subsea Electrical Export Cable + Junction Box
        ModelNode(
            fileLocation = "models/s27_cable.glb",
            onPartTap = { onSelectComponent(ComponentId.SUBSEA_CABLE) },
        ) {
            if (showHotspots || isExploded) {
                Hotspot(
                    position = Position(x = 4.5f, y = 0.5f, z = 1.4f),
                    text = "Subsea Cable",
                    onClick = { onSelectComponent(ComponentId.SUBSEA_CABLE) },
                )
            }
        }

        // 12. Subtle Translucent Reference Waterline Disc (visible in Exterior / Cutaway, hidden in X-Ray)
        ModelNode(
            fileLocation = "models/s27_waterline.glb",
            position = Position(y = heaveM * 0.25f),
            isVisible = !isXray && !showFarm,
        )

        // 13. Animated Energy Conversion Flow Pulses (conceptual — does NOT imply real power)
        if (energyFlowOn && aboveMinWave) {
            val u = ((wavePhaseRad / (2f * PI.toFloat())) % 1f + 1f) % 1f
            // Mechanical pulse traveling down the tension tether
            SphereNode(
                radius = 0.22f,
                color = Color(0xFFEAB308),
                position = Position(y = tetherTopY - tetherLen * u),
            )
            // Electromagnetic induction ring markers pulsing along the stator stack
            for (k in 0..2) {
                val p = (u + k * 0.33f) % 1f
                SphereNode(
                    radius = 0.16f + 0.05f * sin(p * PI.toFloat()),
                    color = Color(0xFF00E5FF),
                    position = Position(
                        x = cos(p * 2f * PI.toFloat() + k) * 0.96f,
                        y = 2.6f + p * 3.8f,
                        z = sin(p * 2f * PI.toFloat() + k) * 0.96f,
                    ),
                )
            }
            // Electrical power pulses traveling out along the subsea export cable
            for (i in 0..2) {
                val c = (u + i * 0.33f) % 1f
                SphereNode(
                    radius = 0.22f,
                    color = Color(0xFF2DD4BF),
                    position = Position(
                        x = 0.8f + c * 5.4f,
                        y = if (c < 0.3f) 1.3f - c * 3.4f else 0.26f,
                        z = c * 1.75f,
                    ),
                )
            }
        }

        // 14. Optional Proposed Offshore Energy Farm (Priority 3 — clearly labelled proposed)
        if (showFarm) {
            // Central seabed collection hub box
            CubeNode(
                size = Size(3.2f, 1.8f, 2.6f),
                color = Color(0xFF0F2942),
                position = Position(x = 9.5f, y = 0.9f, z = 2.2f),
            )
            SphereNode(
                radius = 0.35f,
                color = Color(0xFF00E5FF),
                position = Position(x = 9.5f, y = 2.15f, z = 2.2f),
            )
            for (unit in PROPOSED_FARM_UNITS) {
                val uHeave = sin(wavePhaseRad + unit.phaseOffsetRad) * heaveAmp * 0.85f
                ModelNode(
                    fileLocation = "models/seabased_s27_unit.glb",
                    position = Position(x = unit.xM, y = uHeave * 0.22f, z = unit.zM),
                    onPartTap = { onSelectComponent(ComponentId.BUOY) },
                ) {
                    if (showHotspots) {
                        Hotspot(
                            position = Position(x = 0f, y = 16.5f, z = 0f),
                            text = "${unit.id} (Proposed)",
                            onClick = { onSelectComponent(ComponentId.BUOY) },
                        )
                    }
                }
            }
        }
    }
}
