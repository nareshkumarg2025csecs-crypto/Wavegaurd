# WAVEGUARD — Complete Git Points & Hackathon Staged Timeline

Total commits: **53+** (`bf211d6` → `HEAD`) • Total Git points (tags): **57**

Use this staged timeline to fast-forward your hackathon demo branch while keeping your team focused on physical ESP32/buoy hardware:

```powershell
git clone https://github.com/nareshkumarg2025csecs-crypto/Wavegaurd.git
cd Wavegaurd
git checkout -b hackathon-live checkpoint-20261227-1552
```

Advance at any checkpoint with:

```powershell
git merge --ff-only <tag-name>
```

---

## Phase 1 — Core Prototype, Digital Twin & 3D Explorer (Hour 0–2)

| # | Tag Name | Commit | Description |
|---:|---|---|---|
| 1 | `checkpoint-20261227-1552` | `ac34044` | Clean initial WaveGuard state after clone and `npm install` |
| 2 | `checkpoint-20261227-2018-twin-v2` | `f19a11c` | Interactive 3D Digital Twin v2 (wave simulation, vertical zoom, BMS, faults, SFX) |
| 3 | `checkpoint-20261227-2051-pre-redesign` | `e24823a` | Connected Dashboard, 3D Digital Twin & 3D Explorer with Exit navigation |
| 4 | `version-3` | `0db8815` | Ocean Abyss 4-theme blend, particle morphing, lighthouse island, aurora, coral & fish |

## Phase 2 — ESP32 Wi-Fi Positioning, MySQL & Cesium Earth (Hour 2–5)

| # | Tag Name | Commit | Description |
|---:|---|---|---|
| 5 | `checkpoint-pre-wifi-positioning` | `16555a5` | Pre-Wi-Fi positioning checkpoint |
| 6 | `checkpoint-pre-usb-3d-globe` | `3c31bc6` | MySQL 8.0 database for ESP32 coordinates & operator login auth |
| 7 | `checkpoint-pre-cesium-god-eye` | `6ed8df7` | USB ESP32 Chip ID detection + MySQL manual pin + Three.js globe |
| 8 | `checkpoint-before-globe-rollback` | `a1f4f39` | Pre-Cesium rollback safety point |
| 9 | `version-7` | `a1f4f39` | CesiumJS 3D/2D Earth + Device Location + flat navigation icons |
| 10 | `version-8-clean-cesium` | `40499cc` | 25 ocean layers + 15 live ports + wave sim + flat icons + reports + safe camera |
| 11 | `version-9-zoom-exact` | `5820cb1` | Exact 3D ENU zoom math + fixed slider anchor + clean label LOD |
| 12 | `version-10-smooth-free-zoom` | `8e98a3a` | Native free `zoomIn`/`zoomOut` without sticky anchor lock |
| 13 | `version-11-fixed-center-earth` | `45934b6` | Fixed Earth dead-center above 300 km with tilt/look guards |
| 14 | `version-12-wind-currents-fleet` | `5d4b3ba` | Live ocean wind & currents + 13 maritime/ocean elements |
| 15 | `version-13-silky-zoom` | `7a2f915` | Smooth mid-flight 300 km zoom transition & tile preloading |

## Phase 3 — Multi-Port Analytics, Global Ships, Reports & Mobile PWA (Hour 5–8)

| # | Tag Name | Commit | Description |
|---:|---|---|---|
| 16 | `version-14-multi-port-compare` | `1ba369e` | Multi-port ON/OFF comparison switches & live charts |
| 17 | `version-18` | `1ba369e` | Multi-port comparison milestone checkpoint |
| 18 | `version-19-global-live-ships` | `5447a7e` | Global live AIS ships with blue-box markers & ON/OFF toggle |
| 19 | `version-20-right-side-ships-ui` | `14a7881` | Right-side global ships panel & vessel inspector |
| 20 | `version-21-animated-switches` | `ad2eb0d` | Spring-animated ON/OFF switches, radar pings & sliding metric tabs |
| 21 | `version-22-signed-reports-watermark` | `fa24011` | MySQL HMAC-SHA256 digital signature approval, green tick & 15 port watermarks |
| 22 | `version-23-aligned-chart-godview-tracking` | `c803ec6` | Aligned multi-port bar chart & God's Eye ocean tracking (26 corridors) |
| 23 | `version-24-rate-limit-safe-dual-ais` | `3dc1d22` | Rate-limit safe dual AIS feed, disk snapshot cache & Moving Only filter |
| 24 | `version-25-clean-global-ais-filters` | `fd65174` | Clean global ocean AIS balance (1,800 vessels), vessel-type chips & course arc |
| 25 | `version-26-mobile-pwa-otp-alarm` | `5fa50b1` | OTP-gated mobile PWA, auto-wipe on account delete, surge alarm & emergency reports |
| 26 | `version-27-vercel-ready` | `e7e773c` | `vercel.json` Vite SPA routing & PWA manifest headers |
| 27 | `version-28-indian-ocean-3500-blue-moving` | `e700267` | 3,500 live vessels (Indian Ocean focus) & blue moving-vessel highlights |
| 28 | `version-29-gerstner-tsunami-otp` | `fda658b` | Multi-octave Gerstner waves, foam spray, 3-phase Tsunami Bore & Lab OTP gate |
| 29 | `version-30-sync-off-switch-waveguard-logo` | `1c70228` | Synced OFF switch + official WaveGuard shield favicon & PWA icon |
| 30 | `version-31-fixed-center-all-15-ports-zoom` | `9e24f02` | Fixed-center nadir zoom across all 15 ports via `flyToFixed` |
| 31 | `version-32-verified-port-coordinates` | `98d5fa6` | All 15 maritime ports aligned to verified harbor breakwater coordinates |

## Phase 4 — Ocean Surface Physics, Depth & Tsunami Space Sim (Hour 8–11)

| # | Tag Name | Commit | Description |
|---:|---|---|---|
| 32 | `version-33-cesium-water-surface` | `fde57bc` | Cesium built-in `Water` primitive over Bay of Bengal |
| 33 | `version-34-global-ocean-water-surface` | `9a28b4a` | Global animated Cesium water masked to 1:10m Natural Earth coastlines |
| 34 | `version-35-all-wave-modes-global-water` | `d0d6d3e` | Global water synced to `LIVE/CALM/MOD/ROUGH/EXTREME/SURGE` + `PLAY/PAUSE` |
| 35 | `version-36-separate-ocean-modes-buoy-sim` | `b39264f` | Separated `OCEAN MODES` (global water) from `BUOY SIM` (harbor crest lines) |
| 36 | `version-37-megatsunamis-fpv` | `b33e4f3` | Top 7 historical megatsunamis + First-Person 3D wave ride + Web Audio rumble |
| 37 | `version-38-hologram-3d-buildings` | `bc9a3c3` | GPU `CustomShader` particle-morphing 3D buildings (`hologram` branch) |
| 38 | `version-39-tsunami-unlocked-local-water` | `a7a5e6c` | Unlocked Tsunami testing & local water patches on narrow fjords/lakes |
| 39 | `version-40-ocean-depth-clean-tsunami-icons` | `9417bf2` | GEBCO 2026 Ocean Depth bathymetry, feathered tsunami waves & Flat Icons |
| 40 | `version-41-tsunami-space-swe-okada` | `bcea631` | Independent `src/tsunami/` Okada (1985) + 2D Shallow-Water Equation Web Worker |

## Phase 5 — Light Theme & Mobile Polish (Hour 11–14)

| # | Tag Name | Commit | Description |
|---:|---|---|---|
| 41 | `version-42-pre-light-theme-mobile` | `cd311b8` | Safe checkpoint before Light Theme & mobile UI work |
| 42 | `version-43-theme-system-core` | `e89e2ff` | Dual-theme RGB CSS variables (`Dark Abyss` + `Coastal Daylight Light`) |
| 43 | `version-44-topbar-theme-toggle-icon` | `0a2dff4` | Animated Sun/Moon Flat Icon theme switch in TopBar |
| 44 | `version-45-light-theme-contrast-polish` | `c223c3c` | Theme contrast polish across Sidebar, Cards, Badges & dark Cesium HUD |
| 45 | `version-46-mobile-responsive-polish` | `868d6a3` | Mobile TopBar, scrollable Cesium toolbar & responsive overlays |
| 46 | `version-47-light-blue-theme-legibility-fix` | `9a900b0` | Soft coastal light-blue palette, crisp navy text & theme-aware charts |
| 47 | `version-48-pre-ar-branch` | `c5f3a9b` | Safe checkpoint before creating `ar` branch |

## Phase 6 — WebXR & Native Android ARCore (Hour 14–18)

| # | Tag Name | Commit | Description |
|---:|---|---|---|
| 48 | `version-49-mega-wec-ar-lab` | `0c044de` | Early Mega-WEC AR & Concept Lab experiment (replaced cleanly on `ar`) |
| 49 | `ar-point-1` | `748dfff` | Seabased S2.7 WebXR AR & 3D X-Ray explorer at `/ocean-x-ar` |
| 50 | `version-50-ocean-x-ar-seabased-s27` | `748dfff` | Same milestone (`748dfff`) tagged for WebXR `/ocean-x-ar` |
| 51 | `ar-point-2` | `a97cac3` | Native Kotlin ARCore + SceneView 4.88 Android app (`android-oceanx/`) & debug APK |
| 52 | `ar-point-3` | `fbe4d01` | Photo-matched SG33/S2.7, subsea switchgear hub cage, PBR decals & 20–35 m water depth |
| 53 | `ar-point-4` | `5953386` | Right-side-up buoy/generator decals, lowered mooring rope & official WaveGuard logo |
| 54 | `ar-point-5` | `7b1b929` | Removed Simulated Output overlay card for unobstructed full-screen AR view |

## Phase 7 — Final Photorealistic AR, Deployment & Map Polish (Final Demo)

| # | Tag Name | Commit | Description |
|---:|---|---|---|
| 55 | `ar-point-6` | `b18f17b` | Photorealistic normal-mapped PBR SG33/S2.7, flange gussets, hex bolts, copper coils & seabed rocks |
| 56 | `ar-point-7` | `a52ee09` | GitHub Pages deploy workflow, SPA `basename` & project documentation |
| 57 | `ar-point-8` | `b98d69a` | Cleaned **Device Location** map showing only Earth + device location marker |
