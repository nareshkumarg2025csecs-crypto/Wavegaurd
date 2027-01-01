package com.waveguard.oceanx.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.waveguard.oceanx.R
import com.waveguard.oceanx.data.ComponentId
import com.waveguard.oceanx.data.DataBasis
import com.waveguard.oceanx.data.ENERGY_STEPS
import com.waveguard.oceanx.data.InspectionMode
import com.waveguard.oceanx.data.S27Specs
import com.waveguard.oceanx.data.ScalePreset
import com.waveguard.oceanx.ui.theme.OceanXColors

/** Short, crisp intro overlay launching directly into the live AR camera. */
@Composable
fun IntroOverlay(onStart: () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(Color(0xEE030C16), Color(0xF5041426), Color(0xFA030B14))
                )
            )
            .padding(28.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(OceanXColors.GlassSolid)
                .border(1.dp, OceanXColors.BorderCyan, RoundedCornerShape(24.dp))
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Image(
                painter = painterResource(id = R.drawable.waveguard_logo),
                contentDescription = "WaveGuard Logo",
                modifier = Modifier.size(72.dp),
                contentScale = ContentScale.Fit,
            )
            Spacer(Modifier.height(10.dp))
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .background(Color(0x26EAB308))
                    .border(1.dp, Color(0x88EAB308), RoundedCornerShape(8.dp))
                    .padding(horizontal = 10.dp, vertical = 4.dp),
            ) {
                Text(
                    "WAVEGUARD OCEAN-X • NATIVE AR",
                    color = OceanXColors.Amber,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace,
                    letterSpacing = 0.8.sp,
                )
            }
            Spacer(Modifier.height(14.dp))
            Text(
                "Seabased S2.7\nFull-Scale AR",
                color = OceanXColors.TextPrimary,
                fontSize = 28.sp,
                fontWeight = FontWeight.ExtraBold,
                lineHeight = 32.sp,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(10.dp))
            Text(
                "Stand beside a life-size 100 kW offshore wave energy converter through your camera. All 3D models are bundled offline — no GLB downloads required.",
                color = OceanXColors.TextMuted,
                fontSize = 13.sp,
                lineHeight = 19.sp,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(18.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                SpecMiniBox("Buoy", "6.1 × 2.0 m", "4.4 t", Modifier.weight(1f))
                SpecMiniBox("Generator", "8.3 m tall", "20 t", Modifier.weight(1f))
                SpecMiniBox("Slab", "5.1 × 4.1 m", "100 kW", Modifier.weight(1f))
            }
            Spacer(Modifier.height(22.dp))
            Button(
                onClick = onStart,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp),
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = OceanXColors.Cyan,
                    contentColor = OceanXColors.DarkOnCyan,
                ),
            ) {
                Text("START AR EXPERIENCE", fontWeight = FontWeight.ExtraBold, fontSize = 14.sp)
            }
            Spacer(Modifier.height(8.dp))
            Text(
                "Point at the floor & tap to anchor • Walk around at 1:1 scale",
                color = OceanXColors.TextMuted,
                fontSize = 11.sp,
                textAlign = TextAlign.Center,
            )
        }
    }
}

@Composable
private fun SpecMiniBox(title: String, val1: String, val2: String, modifier: Modifier) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .background(Color(0x14FFFFFF))
            .border(1.dp, OceanXColors.BorderSubtle, RoundedCornerShape(12.dp))
            .padding(vertical = 8.dp, horizontal = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(title.uppercase(), color = OceanXColors.TextMuted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
        Text(val1, color = OceanXColors.TextPrimary, fontSize = 11.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
        Text(val2, color = OceanXColors.Cyan, fontSize = 10.sp, fontFamily = FontFamily.Monospace)
    }
}

/** Minimal mobile-first top status bar with scale & farm controls. */
@Composable
fun OceanXTopBar(
    trackingStatus: String,
    isArMode: Boolean,
    scalePreset: ScalePreset,
    scaleFactor: Float,
    showFarm: Boolean,
    onScalePreset: (ScalePreset) -> Unit,
    onCustomScale: (Float) -> Unit,
    onToggleFarm: () -> Unit,
    onResetPlacement: () -> Unit,
) {
    var scaleMenuOpen by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .statusBarsPadding()
            .padding(horizontal = 12.dp, vertical = 10.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            // Tiny tracking pill
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(14.dp))
                    .background(OceanXColors.GlassSurface)
                    .border(1.dp, if (isArMode) OceanXColors.BorderCyan else Color(0x88EAB308), RoundedCornerShape(14.dp))
                    .padding(horizontal = 10.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier
                        .size(7.dp)
                        .clip(CircleShape)
                        .background(if (isArMode) OceanXColors.Emerald else OceanXColors.Amber)
                )
                Spacer(Modifier.width(7.dp))
                Text(
                    trackingStatus,
                    color = OceanXColors.TextPrimary,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace,
                    letterSpacing = 0.6.sp,
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                val scaleLabel = if (scalePreset == ScalePreset.CUSTOM) {
                    "1:${(1f / scaleFactor.coerceAtLeast(0.02f)).toInt()}"
                } else {
                    scalePreset.label
                }
                GlassChip(
                    label = scaleLabel,
                    active = scaleMenuOpen,
                    onClick = { scaleMenuOpen = !scaleMenuOpen },
                )
                GlassChip(
                    label = if (showFarm) "Farm ON" else "Farm",
                    active = showFarm,
                    onClick = onToggleFarm,
                )
                if (isArMode) {
                    GlassChip(
                        label = "Re-place",
                        active = false,
                        onClick = onResetPlacement,
                    )
                }
            }
        }

        AnimatedVisibility(visible = scaleMenuOpen, enter = fadeIn(), exit = fadeOut()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(OceanXColors.GlassSolid)
                    .border(1.dp, OceanXColors.BorderCyan, RoundedCornerShape(16.dp))
                    .padding(12.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    ScalePreset.entries.forEach { preset ->
                        GlassChip(
                            label = if (preset == ScalePreset.FULL_1_1) "1:1 Full" else preset.label,
                            active = scalePreset == preset,
                            modifier = Modifier.weight(1f),
                            onClick = { onScalePreset(preset) },
                        )
                    }
                }
                if (scalePreset == ScalePreset.CUSTOM) {
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "Custom Scale • ${(scaleFactor * 100).toInt()}% (Buoy ${(6.1f * scaleFactor).let { "%.1f".format(it) }} m wide)",
                        color = OceanXColors.Cyan,
                        fontSize = 11.sp,
                        fontFamily = FontFamily.Monospace,
                    )
                    Slider(
                        value = scaleFactor,
                        onValueChange = onCustomScale,
                        valueRange = 0.05f..1.0f,
                        colors = SliderDefaults.colors(
                            thumbColor = OceanXColors.Cyan,
                            activeTrackColor = OceanXColors.Cyan,
                        ),
                    )
                } else {
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Buoy width: ${"%.2f".format(6.1f * scaleFactor)} m • Generator height: ${"%.2f".format(8.3f * scaleFactor)} m",
                        color = OceanXColors.TextMuted,
                        fontSize = 10.sp,
                        fontFamily = FontFamily.Monospace,
                    )
                }
            }
        }

        if (showFarm) {
            Spacer(Modifier.height(6.dp))
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color(0xD908223A))
                    .border(1.dp, Color(0x662DD4BF), RoundedCornerShape(10.dp))
                    .padding(horizontal = 10.dp, vertical = 5.dp),
            ) {
                Text(
                    "PROPOSED ARRAY • 7 units (illustrative layout, not an existing Seabased site)",
                    color = OceanXColors.Teal,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }
    }
}

/** Compact placement guidance chip shown before the user places the converter. */
@Composable
fun PlacementHintPill(hasFloorHit: Boolean, scaleFactor: Float) {
    val label = if (hasFloorHit) {
        "Tap floor to place Seabased S2.7 (${if (scaleFactor >= 0.99f) "1:1 FULL SCALE" else "${(scaleFactor * 100).toInt()}%"})"
    } else {
        "Move phone slowly over the floor to detect surface…"
    }
    Box(
        modifier = Modifier
            .padding(horizontal = 20.dp)
            .clip(RoundedCornerShape(18.dp))
            .background(OceanXColors.GlassSolid)
            .border(1.dp, if (hasFloorHit) OceanXColors.Cyan else OceanXColors.BorderSubtle, RoundedCornerShape(18.dp))
            .padding(horizontal = 14.dp, vertical = 10.dp),
    ) {
        Text(
            label,
            color = if (hasFloorHit) OceanXColors.Cyan else OceanXColors.TextPrimary,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            textAlign = TextAlign.Center,
        )
    }
}

/** Compact mobile bottom control bar with the exact 7 inspection modes. */
@Composable
fun OceanXBottomBar(
    mode: InspectionMode,
    energyFlowOn: Boolean,
    showHotspots: Boolean,
    onSelectMode: (InspectionMode) -> Unit,
    onToggleEnergy: () -> Unit,
    onToggleParts: () -> Unit,
    onReset: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 10.dp, vertical = 10.dp)
            .clip(RoundedCornerShape(20.dp))
            .background(OceanXColors.GlassSolid)
            .border(1.dp, OceanXColors.BorderCyan, RoundedCornerShape(20.dp))
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 8.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        BarButton("Exterior", mode == InspectionMode.EXTERIOR) { onSelectMode(InspectionMode.EXTERIOR) }
        BarButton("X-Ray", mode == InspectionMode.XRAY) { onSelectMode(InspectionMode.XRAY) }
        BarButton("Cutaway", mode == InspectionMode.CUTAWAY) { onSelectMode(InspectionMode.CUTAWAY) }
        BarButton("Exploded", mode == InspectionMode.EXPLODED) { onSelectMode(InspectionMode.EXPLODED) }
        BarButton("Energy Flow", energyFlowOn, accent = OceanXColors.Teal) { onToggleEnergy() }
        BarButton("Components", showHotspots, accent = OceanXColors.Amber) { onToggleParts() }
        BarButton("Reset", false) { onReset() }
    }
}

@Composable
private fun BarButton(
    label: String,
    active: Boolean,
    accent: Color = OceanXColors.Cyan,
    onClick: () -> Unit,
) {
    Box(
        modifier = Modifier
            .heightIn(min = 44.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(if (active) accent else Color(0x18FFFFFF))
            .border(1.dp, if (active) accent else OceanXColors.BorderSubtle, RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 13.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            label,
            color = if (active) OceanXColors.DarkOnCyan else OceanXColors.TextPrimary,
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
        )
    }
}

@Composable
private fun GlassChip(
    label: String,
    active: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Box(
        modifier = modifier
            .heightIn(min = 38.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(if (active) OceanXColors.Cyan else OceanXColors.GlassSurface)
            .border(1.dp, if (active) OceanXColors.Cyan else OceanXColors.BorderSubtle, RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 6.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            label,
            color = if (active) OceanXColors.DarkOnCyan else OceanXColors.TextPrimary,
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
        )
    }
}

/** Component inspection sheet displayed when tapping any 3D part. */
@Composable
fun ComponentDetailSheet(
    component: ComponentId?,
    onDismiss: () -> Unit,
    onSelectNext: () -> Unit,
) {
    AnimatedVisibility(
        visible = component != null,
        enter = slideInVertically { it } + fadeIn(),
        exit = slideOutVertically { it } + fadeOut(),
    ) {
        component?.let { part ->
            val badgeColor = when (part.basis) {
                DataBasis.PUBLISHED_SPEC -> OceanXColors.Emerald
                DataBasis.ILLUSTRATIVE_CUTAWAY -> OceanXColors.Amber
                DataBasis.THEORETICAL_CALC -> Color(0xFF38BDF8)
                DataBasis.SIMULATED -> OceanXColors.Cyan
            }
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 6.dp)
                    .clip(RoundedCornerShape(18.dp))
                    .background(OceanXColors.GlassSolid)
                    .border(1.dp, OceanXColors.BorderCyan, RoundedCornerShape(18.dp))
                    .padding(14.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .background(badgeColor.copy(alpha = 0.2f))
                            .border(1.dp, badgeColor.copy(alpha = 0.55f), RoundedCornerShape(6.dp))
                            .padding(horizontal = 7.dp, vertical = 3.dp),
                    ) {
                        Text(
                            part.basis.label,
                            color = badgeColor,
                            fontSize = 9.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = FontFamily.Monospace,
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            "Next →",
                            color = OceanXColors.Cyan,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .clickable(onClick = onSelectNext)
                                .padding(horizontal = 6.dp, vertical = 2.dp),
                        )
                        Text(
                            "Close",
                            color = OceanXColors.TextMuted,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .clickable(onClick = onDismiss)
                                .padding(horizontal = 4.dp, vertical = 2.dp),
                        )
                    }
                }
                Spacer(Modifier.height(6.dp))
                Text(part.title, color = OceanXColors.TextPrimary, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(4.dp))
                Text(
                    part.dimensions,
                    color = OceanXColors.Cyan,
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace,
                )
                Spacer(Modifier.height(6.dp))
                Text(part.role, color = OceanXColors.TextPrimary, fontSize = 12.sp, lineHeight = 16.sp)
                Spacer(Modifier.height(3.dp))
                Text(part.detail, color = OceanXColors.TextMuted, fontSize = 11.sp, lineHeight = 15.sp)
            }
        }
    }
}

/** Compact floating Energy Conversion readout shown when Energy Flow is enabled. */
@Composable
fun EnergyFlowPanel(
    visible: Boolean,
    waveHeightM: Float,
    waterDepthM: Float,
    simulatedKw: Float,
    activeStep: Int,
    unitCount: Int,
    onWaveHeightChange: (Float) -> Unit,
    onWaterDepthChange: (Float) -> Unit,
) {
    AnimatedVisibility(visible = visible, enter = fadeIn(), exit = fadeOut()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 4.dp)
                .clip(RoundedCornerShape(16.dp))
                .background(OceanXColors.GlassSolid)
                .border(1.dp, Color(0x662DD4BF), RoundedCornerShape(16.dp))
                .padding(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text(
                        "SIMULATED OUTPUT (${if (unitCount > 1) "$unitCount UNITS" else "SINGLE S2.7"})",
                        color = OceanXColors.Teal,
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace,
                    )
                    Text(
                        "Rated ${S27Specs.RATED_POWER_KW.toInt()} kW/unit • Not live telemetry",
                        color = OceanXColors.TextMuted,
                        fontSize = 10.sp,
                    )
                }
                Text(
                    "${"%.1f".format(simulatedKw * unitCount)} kW",
                    color = OceanXColors.Cyan,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.ExtraBold,
                    fontFamily = FontFamily.Monospace,
                )
            }
            Spacer(Modifier.height(6.dp))
            val step = ENERGY_STEPS.getOrNull(activeStep - 1) ?: ENERGY_STEPS.first()
            Text(
                "Step ${step.step}/6 • ${step.title}: ${step.summary}",
                color = OceanXColors.TextPrimary,
                fontSize = 11.sp,
            )
            Spacer(Modifier.height(2.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    "Wave Hs: ${"%.1f".format(waveHeightM)} m ${if (waveHeightM < S27Specs.MIN_OPERATING_WAVE_M) "(Standby <0.3m)" else ""}",
                    color = if (waveHeightM < S27Specs.MIN_OPERATING_WAVE_M) OceanXColors.Amber else OceanXColors.TextMuted,
                    fontSize = 10.sp,
                    fontFamily = FontFamily.Monospace,
                )
                Text(
                    "24h rated: ${S27Specs.CONTINUOUS_24H_KWH} kWh*",
                    color = OceanXColors.TextMuted,
                    fontSize = 9.sp,
                    fontFamily = FontFamily.Monospace,
                )
            }
            Slider(
                value = waveHeightM,
                onValueChange = onWaveHeightChange,
                valueRange = 0.1f..3.2f,
                colors = SliderDefaults.colors(
                    thumbColor = OceanXColors.Teal,
                    activeTrackColor = OceanXColors.Teal,
                ),
            )
            Text(
                "Water Depth: ${"%.0f".format(waterDepthM)} m (Spec: 20–35 m)",
                color = OceanXColors.Cyan,
                fontSize = 10.sp,
                fontFamily = FontFamily.Monospace,
            )
            Slider(
                value = waterDepthM,
                onValueChange = onWaterDepthChange,
                valueRange = S27Specs.MIN_WATER_DEPTH_M..S27Specs.MAX_WATER_DEPTH_M,
                colors = SliderDefaults.colors(
                    thumbColor = OceanXColors.Cyan,
                    activeTrackColor = OceanXColors.Cyan,
                ),
            )
        }
    }
}
