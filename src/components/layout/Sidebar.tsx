import React from 'react';
import { NavLink } from 'react-router-dom';
import { X } from '../ui/FlatIcons';
import {
  FlatAboutIcon,
  FlatAlertsIcon,
  FlatAnalyticsIcon,
  FlatCubeTwinIcon,
  FlatDashboardIcon,
  FlatExplorerIcon,
  FlatGlobeIcon,
  FlatHistoryIcon,
  FlatLocationIcon,
  FlatLogoIcon,
  FlatNotesIcon,
  FlatOceanIcon,
  FlatSettingsIcon,
} from '../ui/FlatNavIcons';
import { cn } from '../../lib/utils';
import { useWaveGuard } from '../../contexts/WaveGuardContext';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: FlatDashboardIcon, end: true },
  { to: '/analytics', label: 'Analytics', icon: FlatAnalyticsIcon },
  { to: '/alerts', label: 'Alerts', icon: FlatAlertsIcon, showBadge: true },
  { to: '/history', label: 'History', icon: FlatHistoryIcon },
  { to: '/location', label: 'Device Location', icon: FlatLocationIcon },
  { to: '/ocean', label: 'Ocean Data', icon: FlatOceanIcon },
  { to: '/notes', label: 'Report', icon: FlatNotesIcon },
  { to: '/settings', label: 'Settings', icon: FlatSettingsIcon },
  { to: '/about', label: 'About', icon: FlatAboutIcon },
];

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const { unreadAlertsCount, mode, isOffline } = useWaveGuard();

  const navContent = (
    <div className="flex h-full flex-col bg-surface border-r border-border transition-colors duration-200">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-border/80">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/10 border border-primary/35 flex items-center justify-center shadow-glow">
            <FlatLogoIcon size={34} />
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
      <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto" aria-label="Main navigation">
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
                  'group flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-all border',
                  isActive
                    ? 'bg-primary-light text-primary border-primary/35 shadow-[inset_0_0_20px_rgba(0,229,255,0.08)]'
                    : 'text-body border-transparent hover:bg-primary-light/45 hover:text-heading'
                )
              }
            >
              {() => (
                <>
                  <span className="flex items-center gap-3">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 border border-border/80 transition-transform duration-200 group-hover:scale-105">
                      <Icon size={22} />
                    </span>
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
          className="group flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold text-heading bg-surface-2 hover:bg-primary-light/50 transition-colors mt-2 border border-border hover:border-primary/35"
        >
          <span className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 border border-border transition-transform duration-200 group-hover:scale-105">
              <FlatGlobeIcon size={22} />
            </span>
            <span>3D World Globe</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-success-light text-success">
            GEO
          </span>
        </a>

        <a
          href="/digital-twin.html"
          onClick={onCloseMobile}
          className="group flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold text-primary bg-primary-light/70 hover:bg-primary-light transition-colors mt-1.5 border border-primary/30"
        >
          <span className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 border border-primary/25 transition-transform duration-200 group-hover:scale-105">
              <FlatCubeTwinIcon size={22} />
            </span>
            <span>3D Digital Twin</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-primary text-[#030A14]">
            SIM
          </span>
        </a>

        <a
          href="/explorer.html"
          onClick={onCloseMobile}
          className="group flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold text-heading bg-bg hover:bg-primary-light/50 transition-colors mt-1.5 border border-border hover:border-primary/25"
        >
          <span className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 border border-border transition-transform duration-200 group-hover:scale-105">
              <FlatExplorerIcon size={22} />
            </span>
            <span>3D Explorer</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-primary-light text-primary">
            360°
          </span>
        </a>

        <a
          href="/mega-wec.html"
          onClick={onCloseMobile}
          className="group flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold text-heading bg-gradient-to-r from-primary-light/70 to-success-light/60 hover:from-primary-light hover:to-success-light transition-colors mt-1.5 border border-primary/35"
        >
          <span className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 border border-primary/30 transition-transform duration-200 group-hover:scale-105">
              <FlatOceanIcon size={22} />
            </span>
            <span>Mega-WEC AR</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-primary text-[#030A14]">
            AR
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
