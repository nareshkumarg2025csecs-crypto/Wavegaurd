# WaveGuard — IoT Wave Energy Monitoring & Protection System

**Monitor • Protect • Sustain**

WaveGuard is a responsive engineering dashboard for a small-scale Wave Energy Converter (WEC) prototype. It monitors a floating buoy driving a DC motor generator in a wave tank using an ESP32, an ultrasonic water-surface sensor, an MPU6050 IMU, and an INA219 voltage/current sensor.

For the complete project report—including implemented screens, system architecture, data flows, backend APIs, ocean and location features, limitations, and setup—see [docs/PROJECT_DOCUMENTATION.md](docs/PROJECT_DOCUMENTATION.md).

## Tech Stack
- **Frontend:** React (Vite) + TypeScript, Tailwind CSS, React Router
- **Charts & Icons:** Recharts, Lucide React
- **Backend & Realtime:** Supabase (PostgreSQL, Realtime, Auth, RLS)

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env`:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-or-publishable-key
   VITE_DATA_MODE=mock
   ```
   - Keep `VITE_DATA_MODE=mock` while developing or testing without ESP32 hardware. The built-in simulator generates realistic 1 Hz sinusoidal wave telemetry, correlated power readings, and threshold alerts.
   - Switch to `VITE_DATA_MODE=live` once your Supabase project and ESP32 ingestion endpoint are ready.

3. **Run the development server**
   ```bash
   npm run dev
   ```

## Supabase Setup

1. Open **SQL Editor → New query** in your Supabase dashboard, paste the contents of `supabase/schema.sql`, and click **Run**.
2. Verify **Database → Replication / Publications** has `telemetry` and `alerts` enabled for Realtime.
3. In **Authentication → Providers**, ensure **Email** is enabled (you can disable *Confirm email* during development).
4. Create a user in **Authentication → Users → Add user** (check *Auto confirm*), then sign in on `/login`.

## Project Structure

```
src/
├── components/
│   ├── charts/        # WavePowerChart, BuoyMotionChart
│   ├── layout/        # Sidebar, TopBar, AppLayout
│   └── ui/            # Card, MetricCard, StatusBadge, EmptyState, Skeleton
├── contexts/          # AuthContext, WaveGuardContext
├── lib/               # supabase.ts, utils.ts
├── pages/             # Dashboard, Analytics, Alerts, History, Notes, Settings, About, Login
├── services/          # dataService.ts, mockEngine.ts, thresholdChecker.ts
└── types/             # waveguard.ts
supabase/
└── schema.sql         # Tables, indexes, RLS policies, Realtime & seed data
```
