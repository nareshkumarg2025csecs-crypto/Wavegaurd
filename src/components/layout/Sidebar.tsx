import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Bell,
  Box,
  ChartNoAxesCombined,
  Compass,
  Globe,
  History,
  Info,
  LayoutDashboard,
  MapPin,
  NotebookPen,
  Settings2,
  Waves,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useWaveGuard } from '../../contexts/WaveGuardContext';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/analytics', label: 'Analytics', icon: ChartNoAxesCombined },
  { to: '/alerts', label: 'Alerts', icon: Bell, showBadge: true },
  { to: '/history', label: 'History', icon: History },
  { to: '/location', label: 'Device Location', icon: MapPin },
  { to: '/notes', label: 'Notes', icon: NotebookPen },
  { to: '/settings', label: 'Settings', icon: Settings2 },
  { to: '/about', label: 'About', icon: Info },
];

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const { unreadAlertsCount, mode, isOffline } = useWaveGuard();

  const navContent = (
    <div className="flex h-full flex-col bg-[#040A16] border-r border-border">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-border/80">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/15 border border-primary/45 flex items-center justify-center text-primary shadow-glow">
            <Waves size={22} strokeWidth={1.8} />
          </div>
          <div>
            <span className="font-heading text-lg font-bold text-heading tracking-tight block leading-none">
              WaveGuard
            </span>
            <span className="text-[11px] font-medium text-muted tracking-wide mt-1 block">
              Monitor • Protect • Sustain
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden rounded-lg p-1.5 text-body hover:bg-bg"
          aria-label="Close navigation"
        >
          <X size={20} strokeWidth={1.8} />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                cn(
                  'group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all border',
                  isActive
                    ? 'bg-primary-light text-primary border-primary/30 shadow-[inset_0_0_20px_rgba(34,197,94,0.08)]'
                    : 'text-body border-transparent hover:bg-white/5 hover:text-heading'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-3">
                    <Icon
                      size={20}
                      strokeWidth={1.8}
                      className={cn(
                        'transition-colors',
                        isActive ? 'text-primary' : 'text-body group-hover:text-heading'
                      )}
                    />
                    <span>{item.label}</span>
                  </span>
                  {item.showBadge && unreadAlertsCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-danger text-white text-[11px] font-semibold tabular-nums">
                      {unreadAlertsCount > 99 ? '99+' : unreadAlertsCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}

        <a
          href="/globe.html"
          onClick={onCloseMobile}
          className="group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold text-heading bg-surface-2 hover:bg-primary-light/50 transition-colors mt-1.5 border border-border hover:border-primary/35"
        >
          <span className="flex items-center gap-3">
            <Globe size={20} strokeWidth={1.8} className="text-success" />
            <span>3D World Globe</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-success-light text-success">
            GEO
          </span>
        </a>

        <a
          href="/digital-twin.html"
          onClick={onCloseMobile}
          className="group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold text-primary bg-primary-light/60 hover:bg-primary-light transition-colors mt-3 border border-primary/20"
        >
          <span className="flex items-center gap-3">
            <Box size={20} strokeWidth={1.8} className="text-primary" />
            <span>3D Digital Twin</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-primary text-white">
            SIM
          </span>
        </a>

        <a
          href="/explorer.html"
          onClick={onCloseMobile}
          className="group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold text-heading bg-bg hover:bg-primary-light/50 transition-colors mt-1.5 border border-border hover:border-primary/25"
        >
          <span className="flex items-center gap-3">
            <Compass size={20} strokeWidth={1.8} className="text-primary" />
            <span>3D Explorer</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-primary-light text-primary">
            360°
          </span>
        </a>
      </nav>

      {/* Bottom Data Mode Footer */}
      <div className="p-4 border-t border-border/80">
        <div className="rounded-xl bg-bg border border-border px-3.5 py-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-heading">Telemetry Source</span>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full',
                isOffline
                  ? 'bg-danger-light text-danger'
                  : mode === 'live'
                  ? 'bg-success-light text-success'
                  : 'bg-primary-light text-primary'
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  isOffline ? 'bg-danger' : mode === 'live' ? 'bg-success' : 'bg-primary'
                )}
              />
              {isOffline ? 'Offline' : mode === 'live' ? 'Supabase Live' : 'Simulator'}
            </span>
          </div>
          <p className="text-[11px] text-muted mt-1.5 leading-relaxed">
            {mode === 'live'
              ? 'Realtime Postgres stream active.'
              : 'Mock wave generator active (1 Hz).'}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-heading/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] shadow-xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
};
