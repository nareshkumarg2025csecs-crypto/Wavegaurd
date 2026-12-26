import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { useWaveGuard } from '../../contexts/WaveGuardContext';

export const AppLayout: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isOffline, error, refreshAll, selectedDeviceId } = useWaveGuard();

  return (
    <div className="min-h-screen bg-bg text-body">
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

      <div className="lg:pl-64 flex flex-col min-h-screen">
        <TopBar onOpenMobileMenu={() => setMobileOpen(true)} />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6">
          {error && (
            <div className="rounded-2xl border border-danger/30 bg-danger-light px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm text-danger font-medium">
                <AlertTriangle size={18} strokeWidth={1.8} />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={refreshAll}
                className="inline-flex items-center gap-1.5 rounded-xl bg-surface px-3 py-1.5 text-xs font-semibold text-heading border border-border hover:bg-bg"
              >
                <RefreshCw size={14} strokeWidth={1.8} />
                Retry
              </button>
            </div>
          )}

          {isOffline && (
            <div className="rounded-2xl border border-warning/35 bg-warning-light px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm text-heading">
                <AlertTriangle size={18} strokeWidth={1.8} className="text-warning shrink-0" />
                <div>
                  <span className="font-semibold">No telemetry received from {selectedDeviceId}</span>
                  <span className="text-body ml-1.5">
                    — Device appears offline (no data for 10+ seconds). Waiting for ESP32 stream...
                  </span>
                </div>
              </div>
            </div>
          )}

          <Outlet />
        </main>
      </div>
    </div>
  );
};
