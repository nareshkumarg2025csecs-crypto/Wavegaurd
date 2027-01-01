package com.waveguard.oceanx.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object OceanXColors {
    val DeepNavy = Color(0xFF04101C)
    val GlassSurface = Color(0xCC061829)
    val GlassSolid = Color(0xEE061829)
    val BorderCyan = Color(0x5500E5FF)
    val BorderSubtle = Color(0x2AFFFFFF)
    val Cyan = Color(0xFF00E5FF)
    val Teal = Color(0xFF2DD4BF)
    val OceanBlue = Color(0xFF0284C7)
    val Amber = Color(0xFFEAB308)
    val Emerald = Color(0xFF10B981)
    val TextPrimary = Color(0xFFF1F5F9)
    val TextMuted = Color(0xFF94A3B8)
    val DarkOnCyan = Color(0xFF03101C)
}

private val OceanXDarkScheme = darkColorScheme(
    primary = OceanXColors.Cyan,
    onPrimary = OceanXColors.DarkOnCyan,
    secondary = OceanXColors.Teal,
    onSecondary = OceanXColors.DarkOnCyan,
    tertiary = OceanXColors.Amber,
    background = OceanXColors.DeepNavy,
    onBackground = OceanXColors.TextPrimary,
    surface = OceanXColors.GlassSolid,
    onSurface = OceanXColors.TextPrimary,
    surfaceVariant = Color(0xFF0C2338),
    onSurfaceVariant = OceanXColors.TextMuted,
)

@Composable
fun OceanXTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = OceanXDarkScheme,
        content = content,
    )
}
