import React from 'react';
import { Activity, Cpu, Database, ShieldCheck, Waves, Zap } from '../components/ui/FlatIcons';
import { Card } from '../components/ui/Card';
import { useWaveGuard } from '../contexts/WaveGuardContext';

export const AboutPage: React.FC = () => {
  const { selectedDeviceId, mode } = useWaveGuard();

  const hardwareBlocks = [
    {
      icon: Waves,
      title: 'Ultrasonic Sensor (HC-SR04)',
      desc: 'Measures instantaneous water-surface distance in the wave tank to compute wave height (cm) and wave period (s).',
    },
    {
      icon: Activity,
      title: 'MPU6050 6-Axis IMU',
      desc: 'Tracks buoy vertical acceleration (Accel Z in m/s²) and pitch/roll tilt angle (°) to detect excessive heave or capsizing risk.',
    },
    {
      icon: Zap,
      title: 'INA219 Power Monitor',
      desc: 'Samples DC motor generator bus voltage (V), load current (A), instantaneous power (W), and cumulative energy (Wh).',
    },
    {
      icon: Cpu,
      title: 'ESP32 Controller & Protection',
      desc: 'Acquires sensor telemetry at 1 Hz, enforces local auto-cutoff relay safety, and streams readings to Supabase over Wi-Fi.',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-heading tracking-tight">
          About WaveGuard
        </h1>
        <p className="text-sm text-body mt-1">
          IoT Monitoring and Protection System for Small-Scale Wave Energy Converters.
        </p>
      </div>

      {/* Hero Rippling Ocean Frosted Banner */}
      <div className="group liquid-glass rounded-2xl relative overflow-hidden p-6 md:p-7 border-primary/30">
        <img
          src="/images/wave-banner-bg.jpg"
          alt="Dark rippling ocean surface"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-50 group-hover:opacity-65 group-hover:scale-105 transition-all duration-700"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#030812]/95 via-[#030812]/72 to-[#030812]/55" />
        <div className="relative z-[1] flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center rounded-full bg-primary/20 border border-primary/40 text-primary px-3 py-1 text-xs font-semibold">
              Monitor • Protect • Sustain
            </span>
            <h2 className="font-heading text-xl font-bold text-white">
              Project Overview
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">
              WaveGuard is a laboratory monitoring and protection platform built for a tank-scale
              point-absorber Wave Energy Converter (WEC). A floating buoy drives a DC motor
              generator while an ESP32 continuously samples hydrodynamic motion and electrical
              output, protecting the drivetrain from over-voltage, over-current, and extreme wave
              conditions.
            </p>
          </div>
          <div className="rounded-2xl bg-[#07111F]/88 backdrop-blur-md border border-border p-4 min-w-[240px] space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">Active Device</span>
              <span className="font-semibold text-heading">{selectedDeviceId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Data Mode</span>
              <span className="font-semibold text-primary uppercase">{mode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Sampling Rate</span>
              <span className="font-semibold text-heading">1 Hz (1000 ms)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Offline Watchdog</span>
              <span className="font-semibold text-heading">10 seconds</span>
            </div>
          </div>
        </div>
      </div>

      {/* System Architecture */}
      <Card
        title="System Architecture"
        subtitle="End-to-end telemetry pipeline from tank sensors to Supabase Realtime"
        action={<Database size={18} strokeWidth={1.8} className="text-primary" />}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {hardwareBlocks.map((block) => {
            const Icon = block.icon;
            return (
              <div
                key={block.title}
                className="rounded-xl border border-border bg-bg/60 p-4 flex items-start gap-3.5"
              >
                <div className="h-10 w-10 rounded-xl bg-primary-light text-primary flex items-center justify-center shrink-0">
                  <Icon size={20} strokeWidth={1.8} />
                </div>
                <div>
                  <h3 className="font-heading text-sm font-semibold text-heading">
                    {block.title}
                  </h3>
                  <p className="text-xs text-body mt-1 leading-relaxed">{block.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-5 rounded-xl border border-border bg-bg p-4 flex items-start gap-3">
          <ShieldCheck size={20} strokeWidth={1.8} className="text-success shrink-0 mt-0.5" />
          <div className="text-xs text-body leading-relaxed">
            <span className="font-semibold text-heading block mb-0.5">
              Cloud &amp; Security Layer
            </span>
            Telemetry is persisted in Supabase PostgreSQL with Row-Level Security (RLS).
            Authenticated users have read access to telemetry, alerts, and settings, and full
            ownership of their experiment notes. ESP32 writes are isolated to a dedicated device
            API key / Edge Function ingestion path.
          </div>
        </div>
      </Card>
    </div>
  );
};
