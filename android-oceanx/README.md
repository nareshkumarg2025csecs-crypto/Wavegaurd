# WAVEGUARD OCEAN-X — Native Android AR (`android-oceanx/`)

Native **Kotlin + Jetpack Compose + Google ARCore + Filament (`SceneView 4.88.0`)** mobile AR application for inspecting a life-size **Seabased S2.7-inspired** wave energy converter through an Android smartphone camera.

**Offline-first — zero manual GLB downloads required.** All modular PBR 3D part models (`749 KB` total) are bundled directly inside `app/src/main/assets/models/`.

---

## Features

1. **Camera-Based Full-Scale AR (`1:1` default)**
   - Opens directly into live camera AR after a brief intro screen.
   - Detects horizontal & vertical planes via ARCore with a cyan placement reticle.
   - Tap to anchor the machine at true real-world metric scale (`6.1 m` buoy width, `8.3 m` generator height, `5.1 × 4.1 × 0.65 m` foundation slab).
   - Physically walk around the anchored model; drag/twist/pinch supported via `AnchorNode`.
   - Scale options: **`1:1 Full`**, **`1:5`**, **`1:10`**, and **`Custom`**.
   - **Honest Fallback:** If ARCore is unsupported on the device, launches an interactive **Non-AR 3D Inspector** (`SceneView` with studio shadow stage), clearly labelled as non-AR.

2. **Redesigned Offshore Machine (Non-Rocket Silhouette)**
   - Broad low-profile marine-yellow octagonal hollow steel buoy (`6.1 × 2.0 m`, `4.4 t`) with fender collar, radial deck bulkheads, lifting pad-eyes, inspection hatch & clevis shackle.
   - Clearly visible armored vertical tension tether (illustrative visual length/diameter).
   - Flat-shouldered bolted cylindrical pressure hull (`8.3 m` tall, `1.3 m` pipe Ø, `20 t`) with horizontal stiffener bands and 4 squared-off industrial cooling/guide fins (`2.3 m` max Ø) — NO rocket cone or swept fins.
   - Broad rectangular concrete gravity foundation slab (`5.1 × 4.1 × 0.65 m`) with steel pedestal & 8 gusset brackets seated flush at `y = 0`.
   - Armored subsea export cable & seabed junction box.

3. **Underwater Inspection Modes**
   - **Exterior** — opaque marine pressure hull & translucent reference waterline disc.
   - **X-Ray** — translucent cyan generator half-shells exposing stator coils, translator & springs.
   - **Cutaway** — front half-shell hidden cleanly, rear shell solid white.
   - **Exploded** — animated separation offsets with tappable component labels (`Hotspot`).
   - **Components** — tap any 3D part for published specs vs. illustrative cutaway disclosures.

4. **Energy Conversion & Proposed Offshore Farm**
   - Synchronized buoy heave, translator stroke, tether stretch, and animated energy flow pulses along tether, stator & subsea cable.
   - Clearly distinguishes **Rated `100 kW` continuous calculations** from **Simulated** variable-wave output (`Hs` slider with `0.3 m` minimum operating cutoff).
   - Optional **`Farm`** toggle showing 7 S2.7-inspired units (clearly labelled *Proposed Array Visualization*).

---

## Published Specs vs. Illustrative Reconstruction

| Component | Published Spec | Basis |
|---|---|---|
| Surface buoy | `6.1 m` max width × `2.0 m` height, `4.4 t` | Published S2.7 spec |
| Linear generator | `8.3 m` height, `1.3 m` pipe Ø, `2.3 m` Ø w/ fins, `20 t` | Published S2.7 spec |
| Foundation plate | `5.1 × 4.1 × 0.65 m` | Published S2.7 spec |
| Rated power | `100 kW` (`2,400 kWh / 24h` continuous rated) | Theoretical calc |
| Internal coils, translator, springs, tether length | Reconstructed visually | **Illustrative Cutaway** |

Reference: https://seabased.com/the-technology

---

## Rebuild Bundled GLBs (Optional)

From the WAVEGUARD repository root:

```powershell
node scripts/generate-oceanx-glb.mjs
```

---

## Build & Install Debug APK

Requirements: **JDK 21**, **Android SDK Platform 37**, **Build-Tools 37.0.0**.

```powershell
cd android-oceanx
.\gradlew.bat assembleDebug
```

Output APK:
```
android-oceanx\app\build\outputs\apk\debug\app-debug.apk
```

Install onto a connected ARCore-compatible Android phone (with USB Debugging enabled):

```powershell
adb install -r app\build\outputs\apk\debug\app-debug.apk
```
