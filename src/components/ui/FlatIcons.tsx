/**
 * WAVEGUARD Flat Vector Icon Library
 * ---------------------------------------------------------------------------
 * Drop-in replacement for lucide-react across the entire application.
 * Multi-tone Flaticon-style solid/layered SVG graphics matched to the
 * Deep Abyss ocean palette (#00E5FF, #0EA5E9, #2DD4BF, #10B981, #F59E0B,
 * #F43F5E, #A78BFA). Micro directional controls use bold filled geometry
 * with currentColor so they remain crisp on both dark glass and bright cyan.
 */
import React from 'react';
import {
  FlatAlertsIcon,
  FlatAnalyticsIcon,
  FlatCubeTwinIcon,
  FlatExplorerIcon,
  FlatGlobeIcon,
  FlatHistoryIcon,
  FlatLocationIcon,
  FlatLogoIcon,
  FlatNotesIcon,
  FlatSettingsIcon,
} from './FlatNavIcons';

export interface FlatIconProps {
  size?: number | string;
  className?: string;
  strokeWidth?: number | string;
  style?: React.CSSProperties;
  'aria-hidden'?: boolean | 'true' | 'false';
}

export type FlatIconComponent = React.FC<FlatIconProps>;
export type LucideIcon = FlatIconComponent;

const svgProps = ({ size = 18, className, style }: FlatIconProps) => ({
  width: size,
  height: size,
  viewBox: '0 0 32 32',
  fill: 'none',
  className,
  style: { flexShrink: 0, ...style },
  'aria-hidden': true as const,
});

// Reuse sidebar hero flat emblems
export const Bell: FlatIconComponent = ({ size = 18, className }) => (
  <FlatAlertsIcon size={Number(size)} className={className} />
);
export const Box: FlatIconComponent = ({ size = 18, className }) => (
  <FlatCubeTwinIcon size={Number(size)} className={className} />
);
export const Compass: FlatIconComponent = ({ size = 18, className }) => (
  <FlatExplorerIcon size={Number(size)} className={className} />
);
export const Globe: FlatIconComponent = ({ size = 18, className }) => (
  <FlatGlobeIcon size={Number(size)} className={className} />
);
export const History: FlatIconComponent = ({ size = 18, className }) => (
  <FlatHistoryIcon size={Number(size)} className={className} />
);
export const MapPin: FlatIconComponent = ({ size = 18, className }) => (
  <FlatLocationIcon size={Number(size)} className={className} />
);
export const NotebookPen: FlatIconComponent = ({ size = 18, className }) => (
  <FlatNotesIcon size={Number(size)} className={className} />
);
export const Waves: FlatIconComponent = ({ size = 18, className }) => (
  <FlatLogoIcon size={Number(size)} className={className} />
);
export const Settings2: FlatIconComponent = ({ size = 18, className }) => (
  <FlatSettingsIcon size={Number(size)} className={className} />
);
export const ChartNoAxesCombined: FlatIconComponent = ({ size = 18, className }) => (
  <FlatAnalyticsIcon size={Number(size)} className={className} />
);

// --- Ocean, Energy & Sensor Flat Icons ---
export const Activity: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="2.5" y="4.5" width="27" height="23" rx="6" fill="#0B2440" />
    <rect x="2.5" y="4.5" width="27" height="23" rx="6" stroke="#0EA5E9" strokeWidth="1.6" strokeOpacity="0.65" />
    <path d="M5.5 17H10.2L13 9.5L17.4 22.8L20.8 14L23.2 17H26.5" stroke="#00E5FF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="13" cy="9.5" r="2" fill="#2DD4BF" />
    <circle cx="17.4" cy="22.8" r="2" fill="#FBBF24" />
  </svg>
);

export const Zap: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <circle cx="16" cy="16" r="13.5" fill="#1E293B" />
    <circle cx="16" cy="16" r="11.2" fill="#F59E0B" fillOpacity="0.22" />
    <path d="M18.2 4.5L8.2 17.8H15.4L13.5 27.5L23.8 14H16.6L18.2 4.5Z" fill="#FACC15" />
    <path d="M18.2 4.5L16.6 14H23.8L13.5 27.5L15.4 17.8L18.2 4.5Z" fill="#F59E0B" />
  </svg>
);

export const Gauge: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M4.5 21.5A12.5 12.5 0 0 1 27.5 21.5" fill="#0B2440" />
    <path d="M5.8 21A11.2 11.2 0 0 1 11.5 11.2L14 15.5A6.4 6.4 0 0 0 10.6 21H5.8Z" fill="#2DD4BF" />
    <path d="M11.5 11.2A11.2 11.2 0 0 1 21 11.5L18.4 15.6A6.4 6.4 0 0 0 14 15.5L11.5 11.2Z" fill="#FACC15" />
    <path d="M21 11.5A11.2 11.2 0 0 1 26.2 21H21.4A6.4 6.4 0 0 0 18.4 15.6L21 11.5Z" fill="#F43F5E" />
    <path d="M16 21.5L22.5 14" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
    <circle cx="16" cy="21.5" r="3.4" fill="#00E5FF" stroke="#030812" strokeWidth="1.4" />
  </svg>
);

export const BatteryCharging: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="2.5" y="7.5" width="23.5" height="17" rx="4" fill="#0F2942" stroke="#2DD4BF" strokeWidth="1.8" />
    <rect x="26.5" y="12.2" width="3.2" height="7.6" rx="1.4" fill="#2DD4BF" />
    <rect x="5" y="10" width="18.5" height="12" rx="2.2" fill="#10B981" fillOpacity="0.35" />
    <path d="M15.8 9.2L10.5 16.5H14.5L13.2 22.8L19.2 15H15L15.8 9.2Z" fill="#FACC15" />
  </svg>
);

export const Cpu: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="10" y="2.5" width="2.5" height="4.5" rx="1" fill="#38BDF8" />
    <rect x="15" y="2.5" width="2.5" height="4.5" rx="1" fill="#38BDF8" />
    <rect x="20" y="2.5" width="2.5" height="4.5" rx="1" fill="#38BDF8" />
    <rect x="10" y="25" width="2.5" height="4.5" rx="1" fill="#38BDF8" />
    <rect x="15" y="25" width="2.5" height="4.5" rx="1" fill="#38BDF8" />
    <rect x="20" y="25" width="2.5" height="4.5" rx="1" fill="#38BDF8" />
    <rect x="2.5" y="10" width="4.5" height="2.5" rx="1" fill="#2DD4BF" />
    <rect x="2.5" y="15" width="4.5" height="2.5" rx="1" fill="#2DD4BF" />
    <rect x="2.5" y="20" width="4.5" height="2.5" rx="1" fill="#2DD4BF" />
    <rect x="25" y="10" width="4.5" height="2.5" rx="1" fill="#2DD4BF" />
    <rect x="25" y="15" width="4.5" height="2.5" rx="1" fill="#2DD4BF" />
    <rect x="25" y="20" width="4.5" height="2.5" rx="1" fill="#2DD4BF" />
    <rect x="6.5" y="6.5" width="19" height="19" rx="4" fill="#0F2942" stroke="#00E5FF" strokeWidth="1.8" />
    <rect x="11" y="11" width="10" height="10" rx="2" fill="#0EA5E9" />
    <circle cx="16" cy="16" r="2.2" fill="#FDE68A" />
  </svg>
);

export const Thermometer: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="12.5" y="3" width="7" height="19" rx="3.5" fill="#E2E8F0" />
    <circle cx="16" cy="23" r="6.2" fill="#E2E8F0" />
    <rect x="14.3" y="10.5" width="3.4" height="11" rx="1.7" fill="#F43F5E" />
    <circle cx="16" cy="23" r="4.1" fill="#EF4444" />
    <circle cx="14.7" cy="21.7" r="1.2" fill="#FECACA" />
  </svg>
);

export const Droplets: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M12.5 5.5C12.5 5.5 5.5 14 5.5 19.8C5.5 23.7 8.6 26.8 12.5 26.8C16.4 26.8 19.5 23.7 19.5 19.8C19.5 14 12.5 5.5 12.5 5.5Z" fill="#0EA5E9" />
    <path d="M22.5 8.5C22.5 8.5 18 14 18 17.8C18 20.3 20 22.3 22.5 22.3C25 22.3 27 20.3 27 17.8C27 14 22.5 8.5 22.5 8.5Z" fill="#2DD4BF" />
    <ellipse cx="10.2" cy="19.5" rx="1.6" ry="3.2" transform="rotate(-15 10.2 19.5)" fill="#BAE6FD" fillOpacity="0.7" />
  </svg>
);

export const Wind: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M3.5 12H20.5C22.4 12 24 10.4 24 8.5C24 6.6 22.4 5 20.5 5C18.9 5 17.5 6.1 17.1 7.6" stroke="#38BDF8" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M3.5 18H24.5C26.4 18 28 19.6 28 21.5C28 23.4 26.4 25 24.5 25C22.9 25 21.5 23.9 21.1 22.4" stroke="#00E5FF" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M7.5 24H15.5" stroke="#2DD4BF" strokeWidth="3.2" strokeLinecap="round" />
  </svg>
);

export const Layers: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M16 20L28.5 13.5L16 7L3.5 13.5L16 20Z" fill="#0369A1" />
    <path d="M16 26L28.5 19.5L25 17.7L16 22.4L7 17.7L3.5 19.5L16 26Z" fill="#2DD4BF" />
    <path d="M16 17L28.5 10.5L16 4L3.5 10.5L16 17Z" fill="#00E5FF" />
    <path d="M16 13.2L22.5 9.8L16 6.5L9.5 9.8L16 13.2Z" fill="#E0F2FE" fillOpacity="0.45" />
  </svg>
);

export const Database: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M5 9.5V22.5C5 25.5 9.9 28 16 28C22.1 28 27 25.5 27 22.5V9.5H5Z" fill="#0369A1" />
    <path d="M5 16C5 19 9.9 21.5 16 21.5C22.1 21.5 27 19 27 16V22.5C27 25.5 22.1 28 16 28C9.9 28 5 25.5 5 22.5V16Z" fill="#0284C7" />
    <ellipse cx="16" cy="9.5" rx="11" ry="4.5" fill="#00E5FF" />
    <circle cx="9.8" cy="17.2" r="1.4" fill="#2DD4BF" />
    <circle cx="9.8" cy="23.5" r="1.4" fill="#FDE68A" />
  </svg>
);

export const Radio: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M6.8 6.8C1.7 11.9 1.7 20.1 6.8 25.2" stroke="#0EA5E9" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M25.2 6.8C30.3 11.9 30.3 20.1 25.2 25.2" stroke="#0EA5E9" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M10.8 10.8C7.9 13.7 7.9 18.3 10.8 21.2" stroke="#2DD4BF" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M21.2 10.8C24.1 13.7 24.1 18.3 21.2 21.2" stroke="#2DD4BF" strokeWidth="2.8" strokeLinecap="round" />
    <circle cx="16" cy="16" r="4.2" fill="#00E5FF" />
  </svg>
);

export const Wifi: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M3 12C10.2 5.3 21.8 5.3 29 12" stroke="#0EA5E9" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M7.5 16.8C12.2 12.2 19.8 12.2 24.5 16.8" stroke="#2DD4BF" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M12 21.4C14.2 19.2 17.8 19.2 20 21.4" stroke="#00E5FF" strokeWidth="3.2" strokeLinecap="round" />
    <circle cx="16" cy="25.6" r="2.7" fill="#10B981" />
  </svg>
);

export const WifiOff: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M3 12C10.2 5.3 21.8 5.3 29 12" stroke="#64748B" strokeWidth="3" strokeLinecap="round" />
    <path d="M7.5 16.8C12.2 12.2 19.8 12.2 24.5 16.8" stroke="#64748B" strokeWidth="3" strokeLinecap="round" />
    <circle cx="16" cy="25.6" r="2.6" fill="#EF4444" />
    <path d="M5 5L27 27" stroke="#F43F5E" strokeWidth="3.4" strokeLinecap="round" />
  </svg>
);

export const Usb: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="10" y="3" width="12" height="9" rx="1.8" fill="#CBD5E1" />
    <rect x="12.5" y="5.5" width="2.2" height="3.5" rx="0.6" fill="#0F2942" />
    <rect x="17.3" y="5.5" width="2.2" height="3.5" rx="0.6" fill="#0F2942" />
    <rect x="8" y="11" width="16" height="13" rx="3.5" fill="#A78BFA" />
    <path d="M16 14L19.5 19H12.5L16 14Z" fill="#FFFFFF" />
    <rect x="13" y="24" width="6" height="5" rx="2" fill="#00E5FF" />
  </svg>
);

export const Orbit: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <ellipse cx="16" cy="16" rx="13" ry="6.2" transform="rotate(-30 16 16)" stroke="#00E5FF" strokeWidth="2.2" />
    <circle cx="16" cy="16" r="6" fill="#0EA5E9" />
    <circle cx="14.2" cy="14.2" r="2" fill="#BAE6FD" fillOpacity="0.65" />
    <circle cx="25.5" cy="9.5" r="3" fill="#FBBF24" />
    <circle cx="6.2" cy="22.8" r="2.2" fill="#2DD4BF" />
  </svg>
);

export const Target: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <circle cx="16" cy="16" r="12.5" fill="#0B2440" stroke="#0EA5E9" strokeWidth="2.2" />
    <circle cx="16" cy="16" r="7.8" fill="#0369A1" stroke="#2DD4BF" strokeWidth="1.8" />
    <circle cx="16" cy="16" r="3.4" fill="#F43F5E" />
  </svg>
);

export const Crosshair: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <circle cx="16" cy="16" r="10.2" stroke="#00E5FF" strokeWidth="2.6" />
    <rect x="14.6" y="2" width="2.8" height="6.2" rx="1.4" fill="#2DD4BF" />
    <rect x="14.6" y="23.8" width="2.8" height="6.2" rx="1.4" fill="#2DD4BF" />
    <rect x="2" y="14.6" width="6.2" height="2.8" rx="1.4" fill="#2DD4BF" />
    <rect x="23.8" y="14.6" width="6.2" height="2.8" rx="1.4" fill="#2DD4BF" />
    <circle cx="16" cy="16" r="3" fill="#F43F5E" />
  </svg>
);

// --- Status & Security Flat Icons ---
export const ShieldCheck: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M16 2.5L27 6.8V15.4C27 22.3 22.2 27.6 16 29.8C9.8 27.6 5 22.3 5 15.4V6.8L16 2.5Z" fill="#10B981" />
    <path d="M16 2.5V29.8C22.2 27.6 27 22.3 27 15.4V6.8L16 2.5Z" fill="#34D399" fillOpacity="0.45" />
    <path d="M11 16.2L14.6 19.8L21.5 12.2" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ShieldAlert: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M16 2.5L27 6.8V15.4C27 22.3 22.2 27.6 16 29.8C9.8 27.6 5 22.3 5 15.4V6.8L16 2.5Z" fill="#F59E0B" />
    <path d="M16 2.5V29.8C22.2 27.6 27 22.3 27 15.4V6.8L16 2.5Z" fill="#FBBF24" fillOpacity="0.45" />
    <rect x="14.4" y="9.5" width="3.2" height="9.2" rx="1.6" fill="#030812" />
    <circle cx="16" cy="22.4" r="1.9" fill="#030812" />
  </svg>
);

export const AlertTriangle: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M13.8 4.8C14.8 3.1 17.2 3.1 18.2 4.8L29.1 24.4C30 26.1 28.8 28.2 26.9 28.2H5.1C3.2 28.2 2 26.1 2.9 24.4L13.8 4.8Z" fill="#F59E0B" />
    <path d="M16 3.5C16.9 3.5 17.7 4 18.2 4.8L29.1 24.4C30 26.1 28.8 28.2 26.9 28.2H16V3.5Z" fill="#FBBF24" fillOpacity="0.45" />
    <rect x="14.3" y="11" width="3.4" height="8.5" rx="1.7" fill="#030812" />
    <circle cx="16" cy="23.2" r="2" fill="#030812" />
  </svg>
);

export const CheckCircle2: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <circle cx="16" cy="16" r="13.2" fill="#10B981" />
    <path d="M10.2 16.4L14.2 20.4L22.2 11.8" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// --- User, Auth & Communication Flat Icons ---
export const User: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <circle cx="16" cy="16" r="13.5" fill="#0F2942" />
    <circle cx="16" cy="11.5" r="5.2" fill="#00E5FF" />
    <path d="M6.8 25.5C8.5 20.5 12 18.4 16 18.4C20 18.4 23.5 20.5 25.2 25.5C22.8 28.1 19.6 29.5 16 29.5C12.4 29.5 9.2 28.1 6.8 25.5Z" fill="#38BDF8" />
  </svg>
);

export const Mail: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="3" y="6.5" width="26" height="19" rx="4" fill="#0EA5E9" />
    <path d="M4.2 8.2L16 17.5L27.8 8.2" fill="#38BDF8" />
    <path d="M4.5 8.5L16 17.5L27.5 8.5" stroke="#E0F2FE" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Lock: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M10.5 14V10.5C10.5 7.2 13 4.5 16 4.5C19 4.5 21.5 7.2 21.5 10.5V14" stroke="#94A3B8" strokeWidth="3.6" strokeLinecap="round" />
    <rect x="5.5" y="13" width="21" height="15.5" rx="4" fill="#F59E0B" />
    <circle cx="16" cy="19.6" r="2.4" fill="#030812" />
    <rect x="14.9" y="21" width="2.2" height="4" rx="1.1" fill="#030812" />
  </svg>
);

export const LogOut: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="4" y="4" width="14" height="24" rx="3.5" fill="#1E293B" stroke="#64748B" strokeWidth="1.6" />
    <path d="M15 16H27.5" stroke="#F43F5E" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M22.5 11L28 16L22.5 21" stroke="#F43F5E" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// --- Actions & Productivity Flat Icons ---
export const Calendar: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="4" y="6.5" width="24" height="21.5" rx="4" fill="#E2E8F0" />
    <rect x="4" y="6.5" width="24" height="7" rx="3.5" fill="#0EA5E9" />
    <rect x="9.5" y="3.2" width="3" height="6" rx="1.5" fill="#0284C7" />
    <rect x="19.5" y="3.2" width="3" height="6" rx="1.5" fill="#0284C7" />
    <rect x="9" y="17" width="4" height="4" rx="1" fill="#38BDF8" />
    <rect x="15" y="17" width="4" height="4" rx="1" fill="#2DD4BF" />
    <rect x="21" y="17" width="4" height="4" rx="1" fill="#F59E0B" />
  </svg>
);

export const Clock: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <circle cx="16" cy="16" r="13" fill="#0EA5E9" />
    <circle cx="16" cy="16" r="9.8" fill="#0B192C" />
    <path d="M16 9.5V16.2L20.5 19" stroke="#00E5FF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="16" cy="16" r="1.9" fill="#FDE68A" />
  </svg>
);

export const Download: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="4.5" y="22.5" width="23" height="5.5" rx="2.5" fill="#0EA5E9" />
    <path d="M16 4V19" stroke="#2DD4BF" strokeWidth="3.6" strokeLinecap="round" />
    <path d="M9.8 13.5L16 19.8L22.2 13.5" stroke="#00E5FF" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Save: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M5 4H22.5L27.5 9V26C27.5 27.4 26.4 28.5 25 28.5H5C3.6 28.5 2.5 27.4 2.5 26V6.5C2.5 5.1 3.6 4 5 4Z" fill="#0EA5E9" />
    <rect x="8.5" y="4" width="12" height="7.5" rx="1.2" fill="#E0F2FE" />
    <rect x="7.5" y="17" width="16" height="9" rx="1.8" fill="#0B192C" />
    <rect x="10.5" y="19.5" width="10" height="2.2" rx="1" fill="#2DD4BF" />
  </svg>
);

export const Search: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <circle cx="14" cy="14" r="9" fill="#0B2440" stroke="#00E5FF" strokeWidth="3" />
    <circle cx="11.5" cy="11.5" r="2.5" fill="#7DD3FC" fillOpacity="0.6" />
    <path d="M21 21L27.5 27.5" stroke="#2DD4BF" strokeWidth="3.8" strokeLinecap="round" />
  </svg>
);

export const Filter: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M4 6H28L19.5 16.5V26L12.5 22.5V16.5L4 6Z" fill="#38BDF8" />
    <path d="M4 6H28L24.5 10.5H7.5L4 6Z" fill="#00E5FF" />
  </svg>
);

export const Edit2: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M21.8 4.8L27.2 10.2L12.5 24.9L5.5 26.5L7.1 19.5L21.8 4.8Z" fill="#F59E0B" />
    <path d="M21.8 4.8L27.2 10.2L24 13.4L18.6 8L21.8 4.8Z" fill="#F43F5E" />
    <path d="M5.5 26.5L7.1 19.5L12.5 24.9L5.5 26.5Z" fill="#FDE68A" />
  </svg>
);

export const Trash2: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="6" y="10" width="20" height="18" rx="3.2" fill="#EF4444" />
    <rect x="4" y="6.2" width="24" height="3.8" rx="1.8" fill="#F87171" />
    <rect x="11.5" y="3.2" width="9" height="3.5" rx="1.4" fill="#FCA5A5" />
    <rect x="11.2" y="14" width="2.4" height="10" rx="1.2" fill="#FEE2E2" />
    <rect x="18.4" y="14" width="2.4" height="10" rx="1.2" fill="#FEE2E2" />
  </svg>
);

export const TrendingUp: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M4 22.5L12 14.5L17.5 20L27.5 9" stroke="#10B981" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M20.5 9H28V16.5" stroke="#34D399" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const TrendingDown: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M4 9.5L12 17.5L17.5 12L27.5 23" stroke="#F43F5E" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M20.5 23H28V15.5" stroke="#FB7185" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ExternalLink: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="4.5" y="9.5" width="17.5" height="17.5" rx="3.5" fill="#0B2440" stroke="#38BDF8" strokeWidth="2.4" />
    <path d="M14 18L26.5 5.5" stroke="#00E5FF" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M19.5 5.5H26.5V12.5" stroke="#2DD4BF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// --- Crisp Filled Directional & Micro Controls (currentColor for high contrast) ---
export const ArrowRight: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M5 16H25" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
    <path d="M18 8.5L26 16L18 23.5" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ArrowUpRight: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M8.5 23.5L23.5 8.5" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
    <path d="M11.5 8.5H23.5V20.5" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ArrowDownUp: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M10.5 25V7.5M10.5 7.5L6 12M10.5 7.5L15 12" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M21.5 7V24.5M21.5 24.5L17 20M21.5 24.5L26 20" stroke="#2DD4BF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Check: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M6.5 16.5L13 23L25.5 9.5" stroke="currentColor" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const CheckCheck: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M3.5 16.5L9.2 22.2L20 10.5" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M12.5 18.8L15.8 22.2L28 9.8" stroke="#2DD4BF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronDown: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M7.5 12L16 20.5L24.5 12" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronUp: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M7.5 20L16 11.5L24.5 20" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronLeft: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M20 7.5L11.5 16L20 24.5" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronRight: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M12 7.5L20.5 16L12 24.5" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Menu: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="4" y="6.5" width="24" height="3.6" rx="1.8" fill="#00E5FF" />
    <rect x="4" y="14.2" width="18" height="3.6" rx="1.8" fill="#38BDF8" />
    <rect x="4" y="21.9" width="24" height="3.6" rx="1.8" fill="#2DD4BF" />
  </svg>
);

export const X: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M8.5 8.5L23.5 23.5M23.5 8.5L8.5 23.5" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
  </svg>
);

export const Plus: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="14" y="5.5" width="4" height="21" rx="2" fill="currentColor" />
    <rect x="5.5" y="14" width="21" height="4" rx="2" fill="currentColor" />
  </svg>
);

export const Minus: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="5.5" y="14" width="21" height="4" rx="2" fill="currentColor" />
  </svg>
);

export const Play: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M9.5 6.2L26 16L9.5 25.8V6.2Z" fill="currentColor" />
  </svg>
);

export const Pause: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="7" y="5.5" width="6.5" height="21" rx="2.4" fill="currentColor" />
    <rect x="18.5" y="5.5" width="6.5" height="21" rx="2.4" fill="currentColor" />
  </svg>
);

export const Maximize2: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M6 12V6H12M20 6H26V12M26 20V26H20M12 26H6V20" stroke="#00E5FF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Minimize2: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M11 5V11H5M21 5V11H27M27 21H21V27M5 21H11V27" stroke="#FBBF24" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const RefreshCw: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M25.5 14A9.8 9.8 0 1 0 24 21.8" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M20.5 7.5L26 14.5L28 6.8" fill="currentColor" />
  </svg>
);

export const RotateCcw: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M6.8 14A9.8 9.8 0 1 1 8.4 22" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M4.2 6.8L6.5 15L12.8 9.8" fill="currentColor" />
  </svg>
);

export const Loader2: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <circle cx="16" cy="16" r="11.5" stroke="#0EA5E9" strokeWidth="3.6" strokeOpacity="0.28" />
    <path d="M16 4.5A11.5 11.5 0 0 1 27.5 16" stroke="#00E5FF" strokeWidth="3.8" strokeLinecap="round" />
  </svg>
);

// ─── Vibrant Ocean Toolbar Multi-Tone Flat Icons ──────────────────────────────
export const FlatSatIcon: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="3" y="10" width="8.5" height="6.5" rx="1.6" transform="rotate(-35 3 10)" fill="#38BDF8" />
    <rect x="20" y="19" width="8.5" height="6.5" rx="1.6" transform="rotate(-35 20 19)" fill="#0EA5E9" />
    <rect x="11.5" y="11" width="9" height="10" rx="2.5" transform="rotate(-35 11.5 11)" fill="#E0F2FE" />
    <circle cx="16" cy="16" r="2.1" fill="#0284C7" />
    <path d="M21 6.5A6.5 6.5 0 0 1 26.5 12" stroke="#00E5FF" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M20.5 10A3.5 3.5 0 0 1 23.5 13" stroke="#2DD4BF" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

export const FlatMoonIcon: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M21.8 19.6A9.8 9.8 0 0 1 12.4 10.2C12.4 8.3 12.9 6.5 13.8 5A10.6 10.6 0 1 0 27 18.2C25.5 19.1 23.7 19.6 21.8 19.6Z" fill="#818CF8" />
    <circle cx="22.5" cy="9.5" r="1.8" fill="#00E5FF" />
    <circle cx="26" cy="13.5" r="1.1" fill="#E0F2FE" />
  </svg>
);

export const FlatMapGridIcon: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M3.5 8.5L11.5 5.5V23.5L3.5 26.5V8.5Z" fill="#2DD4BF" />
    <path d="M11.5 5.5L20.5 8.5V26.5L11.5 23.5V5.5Z" fill="#0EA5E9" />
    <path d="M20.5 8.5L28.5 5.5V23.5L20.5 26.5V8.5Z" fill="#38BDF8" />
    <circle cx="16" cy="15" r="2.7" fill="#FFFFFF" />
    <circle cx="16" cy="15" r="1.3" fill="#0284C7" />
  </svg>
);

export const FlatDepthIcon: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <rect x="3" y="5" width="26" height="5" rx="2.5" fill="#7DD3FC" />
    <rect x="3" y="12" width="26" height="5" rx="2.5" fill="#0EA5E9" />
    <rect x="3" y="19" width="26" height="5" rx="2.5" fill="#1D4ED8" />
    <path d="M16 9V27" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M11.5 22.8L16 27.6L20.5 22.8" stroke="#00E5FF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const FlatWaveModesIcon: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M3 12C6.5 7.5 10.5 7.5 14 12C17.5 16.5 21.5 16.5 25 12L29 10" stroke="#7DD3FC" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M3 18.5C6.5 14 10.5 14 14 18.5C17.5 23 21.5 23 25 18.5L29 16.5" stroke="#00E5FF" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M3 25C6.5 20.5 10.5 20.5 14 25C17.5 28.5 21.5 28.5 25 25L29 23.5" stroke="#0284C7" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

export const FlatTsunamiIcon: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M4 25C8 22 10 15 16 11C21 7.6 25.5 9.2 26.8 12.6C24.2 12 22.2 13 21.6 15.2C21 17.5 23.4 20.2 28 21.2V26H4V25Z" fill="#F43F5E" />
    <path d="M12.5 12.8C16.2 9.4 21.5 8.5 25.5 11.4" stroke="#FFE4E6" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M4 27H28" stroke="#38BDF8" strokeWidth="2.6" strokeLinecap="round" />
  </svg>
);

export const FlatAnchorIcon: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <circle cx="16" cy="7.5" r="3.2" stroke="#FBBF24" strokeWidth="2.8" />
    <path d="M16 11V26.5M11 14H21" stroke="#F59E0B" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M7.5 18.5C7.5 24 11.5 27 16 27C20.5 27 24.5 24 24.5 18.5" stroke="#FCD34D" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M5.5 19.5L8 16.2L10.5 19.5M21.5 19.5L24 16.2L26.5 19.5" stroke="#FBBF24" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const FlatShipIcon: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path d="M6 19L16 15L26 19L23.5 25H8.5L6 19Z" fill="#00B8FF" />
    <rect x="11" y="10.5" width="10" height="5.5" rx="1.2" fill="#E0F2FE" />
    <rect x="14.5" y="6.5" width="3" height="4.5" rx="0.8" fill="#38BDF8" />
    <path d="M4 27.5C7.5 25.5 10.5 25.5 13 27.5C15.5 25.5 18.5 25.5 21 27.5C23.5 25.5 26 25.5 28 27" stroke="#00E5FF" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

// ─── Attractive TopBar Light / Dark Theme Toggle Flat Icons ───────────────────
export const FlatSunThemeIcon: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <circle cx="16" cy="16" r="7" fill="#F59E0B" />
    <circle cx="16" cy="16" r="4.8" fill="#FDE047" />
    <circle cx="14.3" cy="14.2" r="1.5" fill="#FEF9C3" />
    <path
      d="M16 3.5V6.6M16 25.4V28.5M3.5 16H6.6M25.4 16H28.5M7.2 7.2L9.4 9.4M22.6 22.6L24.8 24.8M24.8 7.2L22.6 9.4M9.4 22.6L7.2 24.8"
      stroke="#F59E0B"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
  </svg>
);

export const FlatMoonThemeIcon: FlatIconComponent = (p) => (
  <svg {...svgProps(p)}>
    <path
      d="M21.5 19.8A9.8 9.8 0 0 1 12.2 10.5C12.2 8.4 12.8 6.5 13.8 4.8A10.8 10.8 0 1 0 27.2 18.2C25.5 19.2 23.6 19.8 21.5 19.8Z"
      fill="#00E5FF"
    />
    <path
      d="M18.6 18.4A8 8 0 0 1 12.2 11.4C10.5 13.2 10.3 16.5 12.6 19.1C14.7 21.4 17.5 21.4 18.6 18.4Z"
      fill="#38BDF8"
      opacity="0.55"
    />
    <path d="M23.5 7.2L24.1 9L25.9 9.6L24.1 10.2L23.5 12L22.9 10.2L21.1 9.6L22.9 9L23.5 7.2Z" fill="#FEF08A" />
    <circle cx="27" cy="14" r="1.2" fill="#E0F2FE" />
  </svg>
);
