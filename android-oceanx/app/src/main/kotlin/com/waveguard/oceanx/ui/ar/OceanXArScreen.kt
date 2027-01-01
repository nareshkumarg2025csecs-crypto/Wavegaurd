package com.waveguard.oceanx.ui.ar

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.google.ar.core.Anchor
import com.google.ar.core.Config
import com.google.ar.core.HitResult as ARHitResult
import com.google.ar.core.Plane
import com.waveguard.oceanx.data.ComponentId
import com.waveguard.oceanx.data.InspectionMode
import com.waveguard.oceanx.data.PROPOSED_FARM_UNITS
import com.waveguard.oceanx.data.S27Specs
import com.waveguard.oceanx.data.ScalePreset
import com.waveguard.oceanx.ui.components.ComponentDetailSheet
import com.waveguard.oceanx.ui.components.EnergyFlowPanel
import com.waveguard.oceanx.ui.components.IntroOverlay
import com.waveguard.oceanx.ui.components.OceanXBottomBar
import com.waveguard.oceanx.ui.components.OceanXTopBar
import com.waveguard.oceanx.ui.components.PlacementHintPill
import com.waveguard.oceanx.ui.components.SeabasedS27Assembly
import com.waveguard.oceanx.ui.theme.OceanXColors
import io.github.sceneview.ar.ARCoreAvailability
import io.github.sceneview.ar.ARSceneView
import io.github.sceneview.ar.arcore.createAnchorOrNull
import io.github.sceneview.math.Position
import io.github.sceneview.math.Size
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos

/**
 * Primary WAVEGUARD OCEAN-X Native Android AR Experience.
 *
 * - Uses Google ARCore + Filament via SceneView 4.88.0.
 * - Opens directly into live camera AR after a brief intro card.
 * - Detects horizontal & vertical planes with a glowing cyan reticle.
 * - Tapping places the life-size Seabased S2.7 converter (1:1 default meters!)
 *   with zero GLB downloads and full walk-around tracking.
 * - Automatically transitions to an honest Non-AR 3D inspector if ARCore is
 *   unsupported on the device.
 */
@Composable
fun OceanXArScreen() {
    var showIntro by remember { mutableStateOf(true) }
    var arCoreStatus by remember { mutableStateOf<ARCoreAvailability?>(null) }

    if (showIntro) {
        IntroOverlay(onStart = { showIntro = false })
        return
    }

    // Honest fallback if this phone cannot run Google ARCore
    if (arCoreStatus == ARCoreAvailability.Unsupported) {
        Fallback3DScreen()
        return
    }

    var placedAnchor by remember { mutableStateOf<Anchor?>(null) }
    var reticleHit by remember { mutableStateOf<ARHitResult?>(null) }
    var trackingLabel by remember { mutableStateOf("SCANNING FLOOR…") }

    var mode by remember { mutableStateOf(InspectionMode.EXTERIOR) }
    var scalePreset by remember { mutableStateOf(ScalePreset.FULL_1_1) }
    var scaleFactor by remember { mutableFloatStateOf(1.0f) }
    var waveHeightM by remember { mutableFloatStateOf(1.6f) }
    var waterDepthM by remember { mutableFloatStateOf(S27Specs.DEFAULT_WATER_DEPTH_M) }
    var energyFlowOn by remember { mutableStateOf(true) }
    var showHotspots by remember { mutableStateOf(false) }
    var showFarm by remember { mutableStateOf(false) }
    var selectedPart by remember { mutableStateOf<ComponentId?>(null) }
    var wavePhase by remember { mutableFloatStateOf(0f) }

    // Smooth synchronized wave clock for live buoy heave, translator stroke & energy pulses
    LaunchedEffect(Unit) {
        var lastNs = withFrameNanos { it }
        while (true) {
            val now = withFrameNanos { it }
            val dt = ((now - lastNs) / 1_000_000_000f).coerceIn(0f, 0.05f)
            lastNs = now
            wavePhase += dt * (2f * PI.toFloat() / 7.2f)
        }
    }

    val aboveMin = waveHeightM >= S27Specs.MIN_OPERATING_WAVE_M
    val waveNorm = ((waveHeightM - 0.3f) / 2.9f).coerceIn(0f, 1f)
    val velNorm = abs(cos(wavePhase))
    val simKw = if (energyFlowOn && aboveMin) {
        S27Specs.RATED_POWER_KW * (0.14f + 0.86f * waveNorm) * (0.3f + 0.7f * velNorm)
    } else 0f
    val activeStep = ((wavePhase / 1.05f).toInt() % 6) + 1

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val centerX = constraints.maxWidth / 2f
        val centerY = constraints.maxHeight / 2f

        ARSceneView(
            modifier = Modifier.fillMaxSize(),
            planeFindingMode = Config.PlaneFindingMode.HORIZONTAL_AND_VERTICAL,
            planeRenderer = placedAnchor == null,
            onARCoreAvailability = { arCoreStatus = it },
            onTrackingFailureChanged = { reason ->
                trackingLabel = when {
                    placedAnchor != null && reason == null -> "ANCHORED • ${if (scalePreset == ScalePreset.FULL_1_1) "1:1" else scalePreset.label}"
                    reason != null -> "TRACKING: ${reason.name.replace('_', ' ')}"
                    reticleHit != null -> "SURFACE READY"
                    else -> "SCANNING FLOOR…"
                }
            },
            onPlaneTap = { hit: ARHitResult, plane: Plane ->
                if (placedAnchor == null && plane.type == Plane.Type.HORIZONTAL_UPWARD_FACING) {
                    hit.createAnchorOrNull()?.let {
                        placedAnchor = it
                        trackingLabel = "ANCHORED • 1:1"
                    }
                }
            },
            onTap = { tap ->
                if (placedAnchor == null) {
                    val created = reticleHit?.createAnchorOrNull() ?: tap.createAnchorOrNull()
                    created?.let {
                        placedAnchor = it
                        trackingLabel = "ANCHORED • ${scalePreset.label}"
                    }
                }
            },
        ) {
            // Glowing placement reticle shown cleanly until user taps to anchor
            if (placedAnchor == null) {
                ReticleNode(
                    xPx = centerX,
                    yPx = centerY,
                    refreshIntervalMs = 80L,
                    planeTypes = setOf(Plane.Type.HORIZONTAL_UPWARD_FACING),
                    onHitResultChanged = { hit ->
                        reticleHit = hit
                        if (hit != null && placedAnchor == null) {
                            trackingLabel = "FLOOR DETECTED"
                        }
                    },
                ) {
                    CylinderNode(
                        radius = 0.42f,
                        height = 0.015f,
                        color = OceanXColors.Cyan,
                        metallic = 0.2f,
                        roughness = 0.2f,
                    )
                    CylinderNode(
                        radius = 0.14f,
                        height = 0.025f,
                        color = Color.White,
                        position = Position(y = 0.01f),
                    )
                    CubeNode(
                        size = Size(0.95f, 0.01f, 0.03f),
                        color = OceanXColors.Teal,
                    )
                }
            }

            // Anchored life-size Seabased S2.7 Converter (draggable / twistable / pinchable!)
            placedAnchor?.let { anchor ->
                AnchorNode(
                    anchor = anchor,
                    apply = { isEditable = true },
                ) {
                    SeabasedS27Assembly(
                        mode = mode,
                        scaleFactor = scaleFactor,
                        waterDepthM = waterDepthM,
                        wavePhaseRad = wavePhase,
                        waveHeightM = waveHeightM,
                        energyFlowOn = energyFlowOn,
                        showHotspots = showHotspots,
                        showFarm = showFarm,
                        onSelectComponent = { selectedPart = it },
                    )
                }
            }
        }

        // Minimal Mobile-First Top Bar
        Column(modifier = Modifier.align(Alignment.TopCenter)) {
            OceanXTopBar(
                trackingStatus = trackingLabel,
                isArMode = true,
                scalePreset = scalePreset,
                scaleFactor = scaleFactor,
                showFarm = showFarm,
                onScalePreset = {
                    scalePreset = it
                    scaleFactor = it.factor
                },
                onCustomScale = {
                    scalePreset = ScalePreset.CUSTOM
                    scaleFactor = it
                },
                onToggleFarm = { showFarm = !showFarm },
                onResetPlacement = {
                    placedAnchor = null
                    selectedPart = null
                    trackingLabel = "SCANNING FLOOR…"
                },
            )
        }

        // Clean Placement Guidance before anchoring
        if (placedAnchor == null) {
            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 110.dp),
            ) {
                PlacementHintPill(hasFloorHit = reticleHit != null, scaleFactor = scaleFactor)
            }
        }

        // Bottom Controls & Contextual Sheets
        Column(modifier = Modifier.align(Alignment.BottomCenter)) {
            EnergyFlowPanel(
                visible = placedAnchor != null && energyFlowOn && selectedPart == null,
                waveHeightM = waveHeightM,
                waterDepthM = waterDepthM,
                simulatedKw = simKw,
                activeStep = activeStep,
                unitCount = if (showFarm) 1 + PROPOSED_FARM_UNITS.size else 1,
                onWaveHeightChange = { waveHeightM = it },
                onWaterDepthChange = { waterDepthM = it },
            )
            ComponentDetailSheet(
                component = selectedPart,
                onDismiss = { selectedPart = null },
                onSelectNext = {
                    val all = ComponentId.entries
                    val idx = selectedPart?.let { all.indexOf(it) } ?: -1
                    selectedPart = all[(idx + 1) % all.size]
                },
            )
            if (placedAnchor != null) {
                OceanXBottomBar(
                    mode = mode,
                    energyFlowOn = energyFlowOn,
                    showHotspots = showHotspots,
                    onSelectMode = { mode = it },
                    onToggleEnergy = { energyFlowOn = !energyFlowOn },
                    onToggleParts = {
                        showHotspots = !showHotspots
                        if (showHotspots && selectedPart == null) selectedPart = ComponentId.BUOY
                    },
                    onReset = {
                        mode = InspectionMode.EXTERIOR
                        showHotspots = false
                        selectedPart = null
                        scalePreset = ScalePreset.FULL_1_1
                        scaleFactor = 1.0f
                    },
                )
            }
        }
    }
}
