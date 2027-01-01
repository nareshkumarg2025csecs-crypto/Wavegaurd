# WAVEGUARD — Free Cloud Hosting Guide (Frontend + Backend + Mobile App)

Both the React/Vite PWA frontend (including `/ocean-x-ar` WebXR) and the FastAPI backend can be hosted **24/7 for free** using **Vercel (Frontend)** + **Render (Backend)**.

---

## 1. Push Latest Branch to GitHub

```powershell
git push origin ar
```

*(If you want `main` updated as well, open a Pull Request on GitHub or merge `ar` into `main`.)*

---

## 2. Deploy Backend Free on Render.com

This repo includes ready-to-deploy [`render.yaml`](../render.yaml) and [`backend/Dockerfile`](../backend/Dockerfile).

1. Sign in at **https://dashboard.render.com** with GitHub.
2. Click **New → Blueprint** and select repository **`nareshkumarg2025csecs-crypto/Wavegaurd`** (branch `ar` or `main`).
3. Render detects **`waveguard-api`** on the **Free** plan (`healthCheckPath: /api/ocean/status`).
4. Set environment variables when prompted:
   - `ALLOWED_ORIGINS`: your Vercel frontend URL (e.g. `https://wavegaurd.vercel.app`)
   - `GOOGLE_GEOLOCATION_API_KEY`: optional (only for live ESP32 Wi-Fi positioning)
   - `DB_ENGINE`: defaults to `sqlite` so it boots immediately for free; set to `mysql` + `MYSQL_HOST` / `MYSQL_PORT` / `MYSQL_USER` / `MYSQL_PASSWORD` / `MYSQL_DB` if connecting a managed MySQL database.
5. Deploy and copy your live backend URL (e.g. `https://waveguard-api.onrender.com`).

> Note: Render Free tier sleeps after 15 min of inactivity and wakes automatically on the first request (~20–40s).

---

## 3. Deploy Frontend + Installable Mobile PWA Free on Vercel

This repo already includes [`vercel.json`](../vercel.json) with SPA routing, `sw.js` revalidation, and `manifest.webmanifest` MIME headers.

1. Sign in at **https://vercel.com** with GitHub.
2. Click **Add New → Project** → import **`nareshkumarg2025csecs-crypto/Wavegaurd`**.
3. Framework auto-detects **Vite** (`npm run build` → `dist/`).
4. Add Environment Variables:
   - `VITE_POSITIONING_API_URL` = your Render backend URL (`https://waveguard-api.onrender.com`)
   - `VITE_OCEANX_APK_URL` = permanent HTTPS URL of `WAVEGUARD-OCEAN-X-AR.apk` (e.g. GitHub Release asset or Google Drive link)
5. Click **Deploy**.

---

## 4. Install on Your Phone (Two Ways)

- **Installable Mobile Web App (PWA — Android & iOS):** Open your live Vercel HTTPS URL in Chrome (Android) or Safari (iOS) → tap **Install app / Add to Home Screen** (or visit `/mobile-download`). Works full-screen with the **WaveGuard shield icon**.
- **Native Android AR App (`WAVEGUARD-OCEAN-X-AR.apk`):** Upload `android-oceanx/app/build/outputs/apk/debug/app-debug.apk` to a **GitHub Release** on your repo (`Releases → Draft new release`) for a permanent, free, fast HTTPS download link, then set `VITE_OCEANX_APK_URL` on Vercel.
