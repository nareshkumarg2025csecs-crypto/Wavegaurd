# WAVEGUARD — Application Documentation and Project Report

## 1. Purpose and scope

WAVEGUARD is a web-based monitoring and research application for a small wave
energy converter (WEC) prototype. It brings together:

- A dashboard for viewing buoy, wave, and generator telemetry.
- Alerts, history, analytics, device settings, and experiment records.
- A device-location workflow using nearby Wi-Fi access points or a manually
  supplied reference coordinate.
- Oceanographic and maritime visualizations, forecasts, and data-source
  metadata.
- A browser-based tsunami scenario demonstration, a mobile-install workflow,
  and lab-report generation and verification.

The repository contains a React/TypeScript web application, a FastAPI backend,
an ESP32 Arduino sketch, Supabase SQL and an Edge Function, a MySQL schema,
Python tests, and standalone browser-based visualization assets.

This report describes the implementation in this repository. It does not claim
that a simulation is an operational forecast, that a software status indicator
has actuated physical hardware, or that optional external services are
configured in every deployment.

## 2. Why the application exists

The project is intended to make a WEC prototype easier to observe and evaluate.
Its telemetry view ties the measured water-surface movement and buoy motion to
the DC generator's electrical output. This helps an operator or researcher
inspect operating conditions, review threshold events, and keep notes with
sensor snapshots.

The wider ocean-data and location views add geographic context for marine
research and demonstrations. The application also includes tools for packaging
lab observations into reports and for distributing a mobile-friendly installed
experience.

## 3. Architecture at a glance

| Layer | Technology | Responsibility |
|---|---|---|
| Main web application | React 19, TypeScript, Vite, React Router | Login, protected application routes, dashboard views, charts, controls, and browser interactions. |
| UI and visualizations | Tailwind CSS, Recharts, Lucide React, CesiumJS-related components, browser Canvas/Web Audio APIs | Layout and charts, interactive maps/globes, visual effects, and browser alarm cues. |
| Telemetry persistence and realtime | Supabase PostgreSQL, Supabase Realtime, Supabase Edge Function | Store and stream device telemetry and alerts; store notes and device settings when live mode is enabled. |
| Application API | Python 3, FastAPI, Pydantic, HTTPX | Authentication, device Wi-Fi location, ocean data, reports, mobile OTP/install handling, and tsunami OTP authorization. |
| Relational storage for API features | MySQL by default; SQLite location-database alternative in the backend code | Accounts, device locations, report approvals, mobile installs, and tsunami authorization records. |
| Device firmware | ESP32 Arduino sketch | Read the ultrasonic, IMU, and power-monitor sensors; post telemetry and periodically submit Wi-Fi scan data. |
| Static/standalone experiences | Files under `public/` | PWA assets and standalone ocean globe, explorer, and digital-twin pages. |

### Main data paths

1. **Sensor telemetry:** The ESP32 samples sensors at about 1 Hz and posts a
   JSON record to the Supabase `ingest-telemetry` Edge Function using the
   `x-device-key` header. The function validates that key, inserts the record
   into `telemetry`, and updates the device's last-seen status.
2. **Dashboard live mode:** The React data service reads Supabase tables and
   subscribes to new telemetry and alert rows with Supabase Realtime.
3. **Dashboard mock mode:** A browser-side simulator creates seed history and
   then emits new telemetry approximately once a second. It does not require
   connected hardware or Supabase.
4. **Wi-Fi location:** The ESP32 periodically sends nearby access-point scan
   data to the FastAPI backend. The backend filters the scan, asks the
   geolocation service for an estimate, and stores the result in its configured
   database. The location page reads that backend API.
5. **Ocean and marine data:** The Ocean Data page calls `/api/ocean/*` on the
   FastAPI backend. The service uses its adapters, source registry, and cache
   to retrieve available data or report that a source is unavailable or
   requires credentials.
6. **Reports and authorization:** The report and mobile workflows call
   `/api/v1/*` on FastAPI. Signed-report, mobile-install, and tsunami OTP
   workflows require a MySQL-capable backend.

## 4. User-facing application

The main web application uses a protected layout. Unauthenticated users are
sent to `/login`; `/mobile-download` is separately accessible for the
OTP-protected mobile download workflow.

| Route | What it provides |
|---|---|
| `/` | **Dashboard.** Current device state and key measurements, wave-versus-power and buoy-motion charts, threshold/collection timeline, recent alerts, device overview, and quick access to reporting. |
| `/analytics` | **Analytics.** Selectable time range and charts for generator power versus wave height, electrical characteristics, and buoy motion/stability. |
| `/alerts` | **Alerts.** Review alert severity, details, and acknowledgement state. The navigation displays an unread-alert badge. |
| `/history` | **History.** Browse/filter stored or simulated telemetry records by date. |
| `/location` | **Device Location.** View Wi-Fi positioning status and history, register a manual reference coordinate, and inspect the location on a Cesium-based 2D/3D Earth view. The page can use Web Serial to read an ESP32 identifier in compatible browsers. |
| `/ocean` | **Ocean Data.** Inspect ocean maps and layers, waves and wind forecasts, currents, temperature, salinity and chlorophyll data, source status, maritime assets, and demonstration scenarios. |
| `/notes` | **Report.** Maintain experiment notes and sensor snapshots, and prepare/download lab reports with selected data, port-symbol watermark, and server-side approval/verification workflow. |
| `/settings` | **Settings.** Edit protection thresholds, auto-cutoff/status preference, device configuration display, and notification preferences, including offline timeout. |
| `/about` | **About.** Describe the system and show its high-level telemetry architecture. |
| `/mobile-download` | **Mobile App Download.** Verify a desktop-issued six-digit OTP, then download the mobile launcher and follow the PWA installation flow. |
| `/login` | **Login.** Sign in or create an operator account through the FastAPI authentication API, or use the mock-mode demo session. |

Unknown routes redirect to `/`.

### Standalone public pages

The `public/` directory also contains standalone entry pages:

- `/digital-twin.html` — a 3D WEC digital-twin and ocean simulation experience.
- `/explorer.html` — a component/system explorer.
- `/globe.html` — a standalone globe experience.

These are static public assets separate from the React Router page list above.
Their presence does not mean their simulations are live device telemetry.

## 5. Device, sensors, and telemetry

The ESP32 sketch in `esp32/waveguard_esp32/` is written for:

- **HC-SR04 ultrasonic sensor:** measures distance to the water surface. The
  firmware compares that distance with a configured calm-water baseline to
  calculate wave height in centimeters.
- **MPU6050 IMU:** provides acceleration used for vertical acceleration and a
  tilt-angle calculation.
- **INA219:** supplies bus voltage and current; the sketch calculates power
  (`voltage × current`) and accumulates energy in watt-hours.

The telemetry record fields are:

| Field | Meaning |
|---|---|
| `wave_height_cm` | Calculated surface displacement from the configured baseline. |
| `wave_period_s` | Wave period value. In the current ESP32 sketch this is a fixed `1.80` seconds, not a measured zero-crossing period. |
| `accel_z` | MPU6050 vertical acceleration with the gravity offset removed by the sketch. |
| `tilt_deg` | Tilt angle calculated from accelerometer axes. |
| `voltage_v`, `current_a` | INA219 electrical measurements. |
| `power_w` | Voltage multiplied by current in the sketch. |
| `energy_wh` | Firmware's accumulated energy estimate. |
| `created_at` | Timestamp assigned by Supabase when a row is inserted. |

The firmware attempts telemetry uploads once per second while Wi-Fi is
connected. It separately performs Wi-Fi positioning scans on a two-minute
interval. It emits a small JSON USB identification line periodically for the
browser location workflow.

The mock generator creates correlated wave, motion, and power readings; starts
with generated historical data; and continues producing points in the browser.
Mock notes, settings, and alerts are stored in browser `localStorage`.
Consequently, mock values are useful for interface development and
demonstration, not measurements from a real WEC.

## 6. Alerts, thresholds, and protection status

The application supports thresholds for maximum wave height, voltage, current,
power, and absolute tilt. The default values in the repository are 4.5 cm,
12.0 V, 1.5 A, 15.0 W, and 25 degrees respectively. Alert evaluation includes
a per-alert-type cooldown to reduce repeated notifications.

In live mode, new telemetry is evaluated in the frontend and resulting alert
rows are inserted into Supabase. In mock mode, the simulator evaluates
thresholds and generates mock alerts. The dashboard also marks the device
online, warning, cutoff, or offline based on telemetry and settings.

**Important hardware boundary:** The dashboard's `cutoff` state and the
`autoCutoff` setting describe software-side threshold/status behavior. The
ESP32 telemetry sketch in this repository does not issue a relay switching
command as part of that telemetry flow. Treat dashboard cutoff status as an
application indication, not confirmation that electrical hardware has been
disconnected. The standalone digital-twin page separately contains a simulated
cutoff visualization.

Notification settings are saved as preferences/configuration. The presence of
an email-alert preference does not itself configure an email delivery service.
Browser alarm cues in the mobile guard are subject to browser notification,
audio, and vibration support and permission.

## 7. Location and positioning

The location workflow has two distinct sources:

1. **Wi-Fi geolocation estimate:** the ESP32 scans nearby Wi-Fi access points.
   The backend filters the scan data and calls the Google Geolocation API when
   configured. The backend records estimated coordinates, accuracy, access
   point count, confidence/status, diagnostic text, and history. Device scan
   submissions require the configured shared device key and are rate-limited.
2. **Manual reference coordinate:** an operator can provide latitude and
   longitude, optionally using the USB-connected ESP32 workflow. This is
   stored as `MANUAL_REFERENCE`; it is not an ESP32 GPS fix or a Wi-Fi
   geolocation result.

The map displays the known estimate/reference and its accuracy information; it
does not manufacture a default device coordinate. Wi-Fi positioning depends
on known nearby stationary access points, so an open-ocean device may have no
usable Wi-Fi location. In that case the API reports an unavailable estimate
while telemetry features remain separate.

The browser's Web Serial flow is browser-dependent (the page specifically
targets compatible Chromium-based browsers). Google credentials belong in the
backend environment, not in frontend code or firmware.

## 8. Ocean, maritime, and tsunami experiences

The Ocean Data page combines geographic visualization with data feeds and
metadata. Backend route coverage includes:

- Dataset registry, source status, metadata, and bathymetry.
- Wave forecasts/time series and available timestamps.
- Wind forecasts and wind grids.
- Currents, temperature, salinity, chlorophyll, sea-level, and observations.
- Live AIS vessel data, vessel statistics, and an individual vessel track.

The repository's ocean adapters identify source, units, resolution, data
classification, and authentication requirements. For example, the code
includes GEBCO bathymetry, Open-Meteo marine forecasts, NOAA/CoastWatch
products, and credential-gated Copernicus Marine and Earth Engine paths. The
Ocean Data page can therefore display source availability or a credentials
requirement rather than a value when a feed cannot be used. Some data is
forecast/model output, some is satellite/interpolated observation, and some
layers are illustrative. These are not interchangeable with measurements from
the WEC prototype.

The page also contains catalogs for oceanographic and maritime visual
elements, including illustrative vessel/asset paths. The project labels these
illustrative elements separately from live AIS tracking. Extreme-wave
emergency scenarios are explicitly presented as simulated demonstrations.

The tsunami space panel computes a demonstration wave field in a Web Worker,
uses regional bathymetry, renders it with Cesium, and exposes scenario/source
and visualization controls. A separate FastAPI OTP workflow can authorize a
lab-engineer tsunami session and write an authorization audit record. The
backend currently returns the six-digit OTP directly; no SMS gateway is
configured. The tsunami visualization is a scenario model/demo, not a
certified tsunami warning or operational prediction service.

## 9. Notes, lab reports, and digital verification

Experiment notes have the categories Observation, Testing, Issue, and
Maintenance. A note can include a snapshot of the latest telemetry. In Supabase
live mode, notes are stored in the `notes` table with user/device identifiers;
mock-mode notes are stored locally in the browser.

The report generator can prepare HTML, printable PDF output, and CSV export for
a selected interval. Its report content can include:

- Summary statistics and selected telemetry rows.
- Selected alerts and notes.
- Device, operator/account, time range, and report identifiers.
- A selected port-symbol crest watermark.
- A server-backed report record and approval status.

The FastAPI report API stores report metadata and a SHA-256 digest of the
canonical report snapshot. An authorized lab engineer/account can approve the
report; the backend creates an HMAC signature and later checks that signature
through the verification-status endpoint. The visible verified mark is tied to
the stored verification fields. The MySQL schema and a configured report/auth
signing secret are needed for this server-backed flow.

The emergency alarm workflow can attempt to register an emergency report
without the ordinary green verification mark. That emergency registration
path is not the same as an engineer-approved signed report.

## 10. Mobile/PWA workflow

The project includes a web app manifest, service worker, and an OTP-gated
mobile-download page. The desktop report/mobile controls can obtain a
six-digit code from the FastAPI service; the code expires after ten minutes
and is consumed once when exchanged for an install token. The backend creates
an HTML launcher bundle for an active install token.

The mobile guard checks the install session periodically. If the backend
reports the install inactive/revoked, the client attempts to clear local and
session storage, browser caches, and service-worker registrations, and signs
the user out. These behaviors require the backend to be reachable for the
revocation check; transient connection errors are tolerated so offline use
isn't immediately interrupted.

The code does not configure an app-store release pipeline. PWA installation
availability and prompts depend on browser and hosting conditions.

## 11. Data storage and main entities

### Supabase schema (`supabase/schema.sql`)

| Table | Use |
|---|---|
| `devices` | Device identity, name, status, and last-seen time. |
| `telemetry` | Timestamped WEC sensor and generator readings. |
| `alerts` | Severity, message, details, acknowledgement, and device association. |
| `notes` | User-owned experiment notes and optional JSON sensor snapshot. |
| `settings` | Device thresholds and notification preferences. |

The schema enables row-level security, defines policies for authenticated
users, adds a notes `updated_at` trigger, enables Realtime publication for
telemetry and alerts, and seeds `WAVEGUARD_001` with default settings.

### MySQL schema (`backend/mysql_schema.sql`)

The API schema includes users, devices, device locations, locate requests, lab
engineers, signed reports, mobile OTPs/install sessions, and tsunami OTP/audit
records. The backend defaults to `DB_ENGINE=mysql`; the Python code also
contains a SQLite location-database alternative. Signed reports, mobile OTP
install management, and tsunami OTP/audit operations explicitly require a
MySQL-capable database implementation.

The project therefore uses **two storage paths**: Supabase for the live WEC
telemetry/dashboard data model and MySQL by default for the FastAPI account,
location, and workflow data model. Configuring one does not automatically
configure the other.

There is also an authentication integration boundary to account for when
enabling live mode: the Supabase schema's data policies target authenticated
Supabase users, while the login and signup form currently calls the FastAPI
MySQL authentication endpoints. The frontend restores a pre-existing
Supabase session if one is present, but does not exchange a FastAPI bearer
token for a Supabase session. A deployment must provide a compatible Supabase
authenticated session/policy arrangement before assuming FastAPI login alone
grants access to the live Supabase tables.

## 12. Backend API reference

The FastAPI app is defined in `backend/main.py`. Its routers expose the
following main routes:

| Prefix | Routes and purpose |
|---|---|
| `/api/v1/auth` | `POST /signup`, `POST /login`, `GET /me`, `POST /logout` for MySQL-backed operator accounts and bearer sessions. |
| `/api/v1` | `GET /health`; device Wi-Fi scan upload; latest location and history; locate request; device-location listing; manual reference location. |
| `/api/ocean` | Status, datasets/metadata, bathymetry, waves/forecast/time series, currents, temperature, salinity, chlorophyll, sea level, observations, wind, wind grid, and live vessel routes/statistics/tracks. |
| `/api/v1/reports` | List/register reports and engineers; approve a report; check signature status. |
| `/api/v1/mobile` | Mobile info and OTP refresh/verification; install session status; account revocation; authorized launcher download bundle. |
| `/api/v1/tsunami` | Request/verify engineer OTP and retrieve tsunami authorization audit records. |

The FastAPI application also configures CORS from `ALLOWED_ORIGINS`. The
location scan upload requires `x-device-key`; the health endpoint reports
database and geolocation configuration status.

## 13. Configuration

### Frontend

Create a root `.env` for Vite as needed. The frontend reads:

| Variable | Purpose |
|---|---|
| `VITE_DATA_MODE` | Set to `live` to use Supabase when both Supabase values are configured; otherwise the application resolves to `mock`. |
| `VITE_SUPABASE_URL` | Supabase project URL. |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon/publishable client key. Never put a service-role key here. |
| `VITE_POSITIONING_API_URL` | Base URL for the FastAPI API used by location/auth/mobile/report views. When omitted, the frontend uses the current host with port `8008`. |
| `VITE_CESIUM_ION_TOKEN` | Optional Cesium Ion token for Cesium features that use it. |

### Backend

`backend/.env.example` documents:

- `DB_ENGINE`, `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`,
  `MYSQL_PASSWORD`, and `MYSQL_DATABASE`.
- `AUTH_TOKEN_SECRET` for signed bearer tokens.
- `DEVICE_API_KEY` shared with device-side scan/ingest configuration.
- `GOOGLE_GEOLOCATION_API_KEY` and `MOCK_GEOLOCATION_MODE`.
- `ALLOWED_ORIGINS`.
- Optional `COPERNICUSMARINE_USERNAME`, `COPERNICUSMARINE_PASSWORD`,
  `EARTHDATA_TOKEN`, and `GEE_PROJECT_ID` for supported scientific-data paths.

Keep actual credentials in local/deployment secret configuration. Do not commit
real `.env` files or place backend secrets in frontend variables.

### ESP32

Before flashing, configure the Wi-Fi credentials, device key, device ID, and
Wi-Fi-location API URL in
`esp32/waveguard_esp32/waveguard_esp32.ino`. Install the Adafruit INA219,
Adafruit MPU6050, and Adafruit Unified Sensor Arduino libraries. The sketch
also includes the adjacent `wifi_positioning.h` module.

## 14. Running the project locally

### Frontend

From the repository root:

```powershell
npm install
npm run dev
```

Vite serves the frontend on port `5173`. To use mock mode, leave
`VITE_DATA_MODE` unset or set it to `mock`; then sign in with the mock session
button. To use live telemetry, configure Supabase, set
`VITE_DATA_MODE=live`, apply `supabase/schema.sql`, and deploy/configure the
telemetry Edge Function with its required secrets.

### FastAPI backend

Prepare `backend/.env` from `backend/.env.example`, apply
`backend/mysql_schema.sql` to the intended MySQL database, and install the
backend requirements:

```powershell
pip install -r backend\requirements.txt
uvicorn backend.main:app --host 0.0.0.0 --port 8008 --reload
```

The frontend's default API base and the ESP32 example URL use port `8008`.
If the backend is started on another port, set `VITE_POSITIONING_API_URL` and
the ESP32 location URL to match. The README's prior example used port `8000`;
the actual frontend and firmware defaults in this repository use `8008`.

The backend health check is available at
`http://localhost:8008/api/v1/health`. Live Wi-Fi geolocation additionally
requires a Google Geolocation API key and a configured device key. The backend
can run with `MOCK_GEOLOCATION_MODE=true` for local location-flow testing
without a live Google lookup.

### Useful validation commands

```powershell
npm run build
npm run lint
pytest -q backend\tests
```

`npm run build` runs the TypeScript project build and Vite production build.
The backend test suite is Python-based; the package manifest does not define a
frontend test script.

## 15. Deployment notes

`vercel.json` configures the Vite frontend build, publishes `dist`, and
rewrites application paths to `index.html`; it also sets headers for the
service worker and web manifest. This is frontend deployment configuration,
not a FastAPI deployment configuration. The backend and its database must be
deployed/configured separately, and frontend API URLs, CORS origins, external
credentials, and device endpoints must be set for that environment.

The service worker and installable PWA experience require appropriate browser
and hosting support. A local development workflow may use HTTP; production
device/backend and PWA deployments should be configured for their intended
secure transport and origin.

## 16. Repository map

```text
src/
  App.tsx                    Routes and authentication protection
  components/                Layout, maps, ocean layers, charts, alarms, UI
  contexts/                  Authentication and shared telemetry state
  lib/                       Supabase client, report generation, utilities
  pages/                     Main routed application screens
  services/                  Data access, mock generator, threshold checks
  tsunami/                   Tsunami scenario model, worker, renderer, panel
  types/                     Shared frontend data types
backend/
  main.py                    FastAPI app assembly and middleware
  *_router.py                Authentication, location, reports, mobile, tsunami
  ocean/                     Ocean adapters, services, metadata, cache, API
  mysql_schema.sql           MySQL API/workflow schema
  tests/                     Python tests for ocean data and Wi-Fi positioning
supabase/
  schema.sql                 Telemetry/dashboard tables, RLS, Realtime, seed
  functions/                 Telemetry ingestion Edge Function
esp32/waveguard_esp32/
  waveguard_esp32.ino        Sensor telemetry and Wi-Fi positioning firmware
  wifi_positioning.h         ESP32 Wi-Fi positioning implementation
public/
  digital-twin.html          Standalone WEC/ocean digital twin
  explorer.html              Standalone component explorer
  globe.html                 Standalone globe
  manifest.webmanifest       PWA metadata
  sw.js                      Service worker
docs/
  WIFI_POSITIONING_SETUP.md  Detailed Wi-Fi location setup notes
  PROJECT_DOCUMENTATION.md   This project report
```

## 17. Known implementation boundaries

- Mock telemetry and the ocean emergency scenarios are demonstrations, not
  physical measurements or warnings.
- The firmware's wave period is currently fixed at 1.80 seconds; the sketch
  notes that a zero-crossing calculation would be needed for measurement.
- The dashboard's cutoff status does not demonstrate a confirmed physical
  relay operation in the ESP32 sketch.
- Wi-Fi location can be unavailable where useful Wi-Fi access points are
  absent; the workflow is not a GPS replacement for open-ocean tracking.
- FastAPI MySQL workflows and Supabase live telemetry are separate
  configuration requirements.
- FastAPI bearer authentication and Supabase authenticated RLS are separate
  session systems in the current frontend; live-mode access needs a compatible
  Supabase session/policy arrangement.
- Some ocean datasets require credentials or network access; cache use and
  source availability affect returned data.
- The tsunami tool is a browser-based scenario demonstration and is not a
  certified alerting or forecasting system.
- Email delivery, SMS delivery, app-store distribution, and a production
  backend deployment pipeline are not configured by the repository's
  frontend build setup.
