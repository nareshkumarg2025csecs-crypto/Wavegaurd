import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, LogOut, Menu, Search, User, Wifi, WifiOff } from '../ui/FlatIcons';
import { useAuth } from '../../contexts/AuthContext';
import { useWaveGuard } from '../../contexts/WaveGuardContext';
import { cn } from '../../lib/utils';

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onOpenMobileMenu }) => {
  const { user, signOut } = useAuth();
  const {
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    isOffline,
    mode,
    searchQuery,
    setSearchQuery,
  } = useWaveGuard();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const initials = (user?.name || 'WG')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-20 bg-surface/95 backdrop-blur border-b border-border px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
      {/* Left: mobile menu + search */}
      <div className="flex items-center gap-3 flex-1 max-w-md">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden rounded-xl p-2 text-body hover:bg-bg border border-border"
          aria-label="Open navigation menu"
        >
          <Menu size={20} strokeWidth={1.8} />
        </button>

        <div className="relative flex-1">
          <Search
            size={17}
            strokeWidth={1.8}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search telemetry, alerts, reports..."
            className="w-full rounded-xl border border-border bg-surface-2 pl-9 pr-3 py-2 text-sm text-heading placeholder:text-muted focus:border-primary focus:bg-surface focus:outline-none transition-colors"
          />
        </div>
      </div>

      {/* Right: Live status pill, device selector, user menu */}
      <div className="flex items-center gap-2.5 sm:gap-3">
        {/* Live / Offline Status Pill */}
        <div
          className={cn(
            'hidden sm:inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium',
            isOffline
              ? 'bg-danger-light text-danger border-danger/25'
              : 'bg-success-light text-success border-success/20'
          )}
          title={
            isOffline
              ? 'No telemetry received for 10+ seconds'
              : `Streaming (${mode === 'live' ? 'Supabase Realtime' : 'Mock Simulator'})`
          }
        >
          {isOffline ? (
            <WifiOff size={14} strokeWidth={1.8} />
          ) : (
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-success" />
            </span>
          )}
          <span>{isOffline ? 'Offline' : 'Live'}</span>
        </div>

        {/* Device Selector */}
        <div className="relative hidden md:flex items-center">
          <Wifi size={15} strokeWidth={1.8} className="absolute left-3 text-primary pointer-events-none" />
          <select
            aria-label="Select WaveGuard device"
            value={selectedDeviceId}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            className="appearance-none rounded-xl border border-border bg-surface-2 pl-8 pr-8 py-1.5 text-xs font-semibold text-heading focus:border-primary focus:outline-none cursor-pointer"
          >
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.id}
              </option>
            ))}
          </select>
          <ChevronDown
            size={14}
            strokeWidth={1.8}
            className="absolute right-2.5 text-muted pointer-events-none"
          />
        </div>

        {/* User Avatar Menu */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex items-center gap-2 rounded-xl border border-border bg-surface px-2 py-1.5 hover:bg-bg transition-colors"
            aria-expanded={menuOpen}
            aria-label="User menu"
          >
            <div className="h-7 w-7 rounded-lg bg-primary-light text-primary flex items-center justify-center text-xs font-semibold">
              {initials}
            </div>
            <div className="hidden sm:block text-left pr-1">
              <p className="text-xs font-semibold text-heading leading-none">{user?.name}</p>
              <p className="text-[11px] text-muted mt-0.5 leading-none">{user?.role}</p>
            </div>
            <ChevronDown size={14} strokeWidth={1.8} className="text-muted hidden sm:block" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-border bg-surface shadow-soft py-2 z-50">
              <div className="px-4 py-2 border-b border-border/70">
                <p className="text-xs font-semibold text-heading truncate">{user?.name}</p>
                <p className="text-[11px] text-muted truncate">{user?.email}</p>
              </div>
              <div className="px-2 pt-1.5">
                <div className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-body">
                  <User size={15} strokeWidth={1.8} />
                  <span>Device: {selectedDeviceId}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    signOut();
                  }}
                  className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-danger hover:bg-danger-light transition-colors mt-1"
                >
                  <LogOut size={15} strokeWidth={1.8} />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
