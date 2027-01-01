package com.waveguard.oceanx.ui.ar

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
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
import com.waveguard.oceanx.data.ComponentId
import com.waveguard.oceanx.data.InspectionMode
import com.waveguard.oceanx.data.PROPOSED_FARM_UNITS
import com.waveguard.oceanx.data.S27Specs
import com.waveguard.oceanx.data.ScalePreset
import com.waveguard.oceanx.ui.components.ComponentDetailSheet
import com.waveguard.oceanx.ui.components.EnergyFlowPanel
import com.waveguard.oceanx.ui.components.OceanXBottomBar
import com.waveguard.oceanx.ui.components.OceanXTopBar
import com.waveguard.oceanx.ui.components.SeabasedS27Assembly
import io.github.sceneview.SceneStage
import io.github.sceneview.SceneView
import io.github.sceneview.rememberSceneCameraState
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos

/**
 * Honest Non-AR 3D Inspection Fallback shown ONLY on devices where Google
 * ARCore is unsupported. Never labelled as camera AR.
 */
@Composable
fun Fallback3DScreen() {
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

    val cameraState = rememberSceneCameraState()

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
    val simKw = if (energyFlowOn && aboveMin) (S27Specs.RATED_POWER_KW * (0.14f + 0.86f * waveNorm) * (0.3f + 0.7f * velNorm)) else 0f
    val activeStep = ((wavePhase / 1.05f).toInt() % 6) + 1

    Box(modifier = Modifier.fillMaxSize()) {
        SceneView(
            modifier = Modifier.fillMaxSize(),
            stage = SceneStage(transparentBackground = false, groundShadow = true, darkBackground = true),
            cameraState = cameraState,
        ) {
            Node {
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

        Column(modifier = Modifier.align(Alignment.TopCenter)) {
            OceanXTopBar(
                trackingStatus = "NON-AR 3D • ARCore Unsupported",
                isArMode = false,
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
                onResetPlacement = { cameraState.recenter() },
            )
        }

        Column(modifier = Modifier.align(Alignment.BottomCenter)) {
            EnergyFlowPanel(
                visible = energyFlowOn && selectedPart == null,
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
                    cameraState.recenter()
                },
            )
        }
    }
}
