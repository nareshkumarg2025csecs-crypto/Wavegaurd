# WAVEGUARD — ESP32 Wi-Fi Positioning System Setup Guide

Estimates the location of the floating WAVEGUARD buoy using the **ESP32's built-in Wi-Fi scanner** + **FastAPI backend** + **Google Geolocation API** (no GPS module required).

> **Important Limitation:** Wi-Fi positioning relies on known nearby stationary Wi-Fi access points. It works near campuses, harbors, buildings, and residential coastlines. **It will NOT return a location in the open ocean with no Wi-Fi networks.** In that case, the dashboard accurately displays `LOCATION UNAVAILABLE — INSUFFICIENT WI-FI DATA` while sensor monitoring and protection continue uninterrupted.

---

## Step 1 — Create a Google Cloud Project
1. Go to [Google Cloud Console](https://console.cloud.google.com/).
2. Click **Select a project → New Project**.
3. Name it `waveguard-positioning` and click **Create**.

## Step 2 — Enable the Google Geolocation API
1. Navigate to **APIs & Services → Library**.
2. Search for **Geolocation API**.
3. Click **Enable**.

## Step 3 — Configure Billing & Usage Quotas
1. Link a billing account under **Billing** (Google offers monthly free credits/tier usage; set a budget alert to avoid surprise charges).
2. Under **APIs & Services → Geolocation API → Quotas**, cap daily requests (e.g., `500 requests/day`) during development.

## Step 4 — Generate a Restricted API Key
1. Go to **APIs & Services → Credentials → Create Credentials → API key**.
2. Click **Edit API key**:
   - **API restrictions:** Select **Restrict key → Geolocation API**.
   - **Application restrictions:** Select **IP addresses** and enter your backend server's public IP (in production).
3. Copy the key. **Never paste it into React frontend code or ESP32 firmware.**

## Step 5 — Configure Backend Environment (`.env`)
```powershell
Copy-Item backend\.env.example backend\.env
```
Edit `backend\.env`:
```env
GOOGLE_GEOLOCATION_API_KEY=YOUR_RESTRICTED_KEY
DEVICE_API_KEY=GENERATE_A_LONG_RANDOM_SECRET
MOCK_GEOLOCATION_MODE=false
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```
*(Optional for Supabase production deployment: run `supabase/migrations/20261227_device_locations.sql` in the Supabase SQL Editor.)*

## Step 6 — Configure ESP32 Credentials
Open `esp32/waveguard_esp32/waveguard_esp32.ino` and update:
- `WIFI_SSID` / `WIFI_PASS`
- `DEVICE_API_KEY` (must match `backend\.env`)
- `WIFI_LOCATION_URL` (HTTPS URL of your FastAPI server, or LAN IP during local testing, e.g., `http://192.168.1.50:8000/api/v1/device/location/wifi-scan`)

## Step 7 — Flash the Updated ESP32 Firmware
1. Open `esp32/waveguard_esp32/waveguard_esp32.ino` in **Arduino IDE**.
2. Ensure `wifi_positioning.h` sits in the **same folder**.
3. Select your ESP32 board & COM port.
4. Click **Upload**, then open Serial Monitor at **115200 baud** to confirm `[LOC]` scan logs.

## Step 8 — Start the FastAPI Backend
```powershell
pip install -r backend\requirements.txt
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```
Check health: `http://localhost:8000/api/v1/health`

## Step 9 — Test Wi-Fi Scanning & Validation
Run automated tests:
```powershell
pytest -v backend\tests\test_wifi_positioning.py
```
Or test manually with `curl` (replace with real AP BSSIDs & your `DEVICE_API_KEY`):
```powershell
curl.exe -X POST http://localhost:8000/api/v1/device/location/wifi-scan `
  -H "Content-Type: application/json" `
  -H "x-device-key: YOUR_DEVICE_API_KEY" `
  -d "{\"device_id\":\"WAVEGUARD_001\",\"access_points\":[{\"bssid\":\"00:1A:2B:3C:4D:01\",\"rssi\":-50,\"channel\":6},{\"bssid\":\"00:1A:2B:3C:4D:02\",\"rssi\":-64,\"channel\":11}]}"
```

## Step 10 — Verify Coordinates in the WAVEGUARD Dashboard
1. Start the React dashboard (`npm.cmd run dev`).
2. Open **http://localhost:5173/location** (or click **Device Location** in the sidebar).
3. Verify:
   - Before any valid scan arrives, it shows `LOCATION UNAVAILABLE — INSUFFICIENT WI-FI DATA`.
   - After a valid scan succeeds, the marker, actual latitude/longitude, **accuracy radius circle**, AP count, confidence level, and **History** table populate from the backend.
