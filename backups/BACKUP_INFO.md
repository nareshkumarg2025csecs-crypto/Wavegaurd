# WAVEGUARD Backup & Rollback Guide

- **Original Git Branch:** `main`
- **Original Clean Commit:** `bf211d6` (`bf211d670cf13c781676c786d5159a1d8e564245`)
- **Rollback Tag:** `checkpoint-20261227-1552`
- **Active Feature Branch:** `feat/waveguard-3d-digital-twin`

## Roll back to the exact original project state
```powershell
git checkout main
git reset --hard checkpoint-20261227-1552
git clean -fd
```

## Notes
- The original WaveGuard React + Vite + Supabase dashboard files remain intact on `main`.
- The upgraded 3D Digital Twin & Ocean Simulation lives in `public/digital-twin.html` and `public/digital-twin/{simulation,scene,ui}.js` so it works natively via Vite (`/digital-twin.html`) and standalone (`file://`) without replacing the React architecture.
