package com.waveguard.oceanx

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.waveguard.oceanx.ui.ar.OceanXArScreen
import com.waveguard.oceanx.ui.theme.OceanXTheme

/**
 * Launches directly into the full-screen WAVEGUARD OCEAN-X Android AR experience.
 */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
        )
        setContent {
            OceanXTheme {
                OceanXArScreen()
            }
        }
    }
}
