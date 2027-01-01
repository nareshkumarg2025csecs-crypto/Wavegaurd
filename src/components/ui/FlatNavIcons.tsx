import React from 'react';

interface FlatIconProps {
  className?: string;
  size?: number;
}

const s = (size = 24) => ({ width: size, height: size, viewBox: '0 0 32 32', fill: 'none' });

export const FlatLogoIcon: React.FC<FlatIconProps> = ({ className, size = 26 }) => (
  <svg {...s(size)} className={className} aria-hidden="true">
    <rect x="2" y="2" width="28" height="28" rx="8" fill="#0B2440" />
    <path d="M2 18.5C6.5 14.5 11.5 21 16 17C20.5 13 25.5 19.5 30 15.5V22C30 26.4 26.4 30 22 30H10C5.6 30 2 26.4 2 22V18.5Z" fill="#0284C7" />
    <path d="M2 22.2C7 18.6 12 24.4 16.5 21C21 17.6 25.5 22.8 30 19.8V22C30 26.4 26.4 30 22 30H10C5.6 30 2 26.4 2 22V22.2Z" fill="#00E5FF" />
    <path d="M6.5 12.5C9.5 9.2 13 9.2 16 12.5C19 15.8 22.5 15.8 25.5 12.5" stroke="#5EEAD4" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="22.5" cy="8.5" r="2.2" fill="#FDE68A" />
  </svg>
);

export const FlatDashboardIcon: React.FC<FlatIconProps> = ({ className, size = 24 }) => (
  <svg {...s(size)} className={className} aria-hidden="true">
    <rect x="3" y="3" width="11.5" height="11.5" rx="3.2" fill="#00E5FF" />
    <rect x="17.5" y="3" width="11.5" height="8.5" rx="3.2" fill="#3B82F6" />
    <rect x="3" y="17.5" width="11.5" height="11.5" rx="3.2" fill="#14B8A6" />
    <rect x="17.5" y="14.5" width="11.5" height="14.5" rx="3.2" fill="#0EA5E9" />
    <rect x="5.5" y="5.5" width="4" height="2" rx="1" fill="#E0F2FE" fillOpacity="0.8" />
    <rect x="20" y="17.5" width="6.5" height="2" rx="1" fill="#E0F2FE" fillOpacity="0.7" />
    <rect x="20" y="21.5" width="4.5" height="2" rx="1" fill="#E0F2FE" fillOpacity="0.55" />
  </svg>
);

export const FlatAnalyticsIcon: React.FC<FlatIconProps> = ({ className, size = 24 }) => (
  <svg {...s(size)} className={className} aria-hidden="true">
    <rect x="3" y="3" width="26" height="26" rx="6" fill="#0F2942" />
    <rect x="6.5" y="17.5" width="4.2" height="7.5" rx="1.4" fill="#38BDF8" />
    <rect x="13.9" y="13" width="4.2" height="12" rx="1.4" fill="#2DD4BF" />
    <rect x="21.3" y="9" width="4.2" height="16" rx="1.4" fill="#00E5FF" />
    <path d="M8.5 14L16 9.5L23.5 6" stroke="#FBBF24" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="8.5" cy="14" r="2" fill="#FDE68A" />
    <circle cx="16" cy="9.5" r="2" fill="#FDE68A" />
    <circle cx="23.5" cy="6" r="2" fill="#F59E0B" />
  </svg>
);

export const FlatAlertsIcon: React.FC<FlatIconProps> = ({ className, size = 24 }) => (
  <svg {...s(size)} className={className} aria-hidden="true">
    <circle cx="16" cy="6.2" r="2.2" fill="#D97706" />
    <path d="M16 7.5C11.3 7.5 8 11.2 8 15.8V20.5L5.4 23.2C4.7 23.9 5.2 25 6.1 25H25.9C26.8 25 27.3 23.9 26.6 23.2L24 20.5V15.8C24 11.2 20.7 7.5 16 7.5Z" fill="#F59E0B" />
    <path d="M16 7.5C13 7.5 10.6 9.3 9.2 12.1L16 25H25.9C26.8 25 27.3 23.9 26.6 23.2L24 20.5V15.8C24 11.2 20.7 7.5 16 7.5Z" fill="#FBBF24" fillOpacity="0.45" />
    <path d="M12.6 25C13.1 27 14.4 28.4 16 28.4C17.6 28.4 18.9 27 19.4 25H12.6Z" fill="#B45309" />
    <circle cx="24" cy="9.5" r="4.6" fill="#EF4444" stroke="#040A16" strokeWidth="1.6" />
  </svg>
);

export const FlatHistoryIcon: React.FC<FlatIconProps> = ({ className, size = 24 }) => (
  <svg {...s(size)} className={className} aria-hidden="true">
    <circle cx="16.5" cy="16" r="11.5" fill="#0F304D" />
    <path d="M16.5 4.5A11.5 11.5 0 1 1 5.6 19.6" stroke="#2DD4BF" strokeWidth="3" strokeLinecap="round" />
    <path d="M4.2 12.2L5.6 18.8L11.6 16.4" fill="#00E5FF" />
    <circle cx="16.5" cy="16" r="7.6" fill="#0B2239" />
    <path d="M16.5 11V16.2L20.3 18.4" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="16.5" cy="16" r="1.7" fill="#00E5FF" />
  </svg>
);

export const FlatLocationIcon: React.FC<FlatIconProps> = ({ className, size = 24 }) => (
  <svg {...s(size)} className={className} aria-hidden="true">
    <ellipse cx="16" cy="25.5" rx="10.5" ry="3.8" fill="#0284C7" fillOpacity="0.45" />
    <ellipse cx="16" cy="25.5" rx="5.5" ry="2" fill="#00E5FF" fillOpacity="0.7" />
    <path d="M16 3C10.5 3 6.2 7.3 6.2 12.7C6.2 19.6 16 26.8 16 26.8C16 26.8 25.8 19.6 25.8 12.7C25.8 7.3 21.5 3 16 3Z" fill="#06B6D4" />
    <path d="M16 3V26.8C16 26.8 25.8 19.6 25.8 12.7C25.8 7.3 21.5 3 16 3Z" fill="#0EA5E9" fillOpacity="0.5" />
    <circle cx="16" cy="12.6" r="5" fill="#F8FAFC" />
    <circle cx="16" cy="12.6" r="2.7" fill="#F43F5E" />
  </svg>
);

export const FlatNotesIcon: React.FC<FlatIconProps> = ({ className, size = 24 }) => (
  <svg {...s(size)} className={className} aria-hidden="true">
    <rect x="4.5" y="4" width="18.5" height="24" rx="3.2" fill="#E2E8F0" />
    <rect x="4.5" y="4" width="18.5" height="6" rx="2.8" fill="#3B82F6" />
    <rect x="7.8" y="2.2" width="2.4" height="4.2" rx="1.2" fill="#93C5FD" />
    <rect x="12.6" y="2.2" width="2.4" height="4.2" rx="1.2" fill="#93C5FD" />
    <rect x="17.4" y="2.2" width="2.4" height="4.2" rx="1.2" fill="#93C5FD" />
    <rect x="8" y="13.2" width="11.5" height="2" rx="1" fill="#64748B" />
    <rect x="8" y="17.4" width="9" height="2" rx="1" fill="#94A3B8" />
    <rect x="8" y="21.6" width="7" height="2" rx="1" fill="#94A3B8" />
    <path d="M26.5 13L18.4 21.1L17.1 25.4L21.4 24.1L29.5 16L26.5 13Z" fill="#F59E0B" />
    <path d="M26.5 13L29.5 16L27.9 17.6L24.9 14.6L26.5 13Z" fill="#F43F5E" />
  </svg>
);

export const FlatSettingsIcon: React.FC<FlatIconProps> = ({ className, size = 24 }) => (
  <svg {...s(size)} className={className} aria-hidden="true">
    <path
      d="M19.3 3H12.7L11.7 6.8C10.9 7.1 10.1 7.6 9.4 8.1L5.7 6.9L2.4 12.6L5.3 15.2C5.2 15.7 5.2 16.3 5.3 16.8L2.4 19.4L5.7 25.1L9.4 23.9C10.1 24.4 10.9 24.9 11.7 25.2L12.7 29H19.3L20.3 25.2C21.1 24.9 21.9 24.4 22.6 23.9L26.3 25.1L29.6 19.4L26.7 16.8C26.8 16.3 26.8 15.7 26.7 15.2L29.6 12.6L26.3 6.9L22.6 8.1C21.9 7.6 21.1 7.1 20.3 6.8L19.3 3Z"
      fill="#475569"
    />
    <circle cx="16" cy="16" r="7.5" fill="#38BDF8" />
    <circle cx="16" cy="16" r="4" fill="#0B192C" />
    <circle cx="16" cy="16" r="1.8" fill="#2DD4BF" />
  </svg>
);

export const FlatAboutIcon: React.FC<FlatIconProps> = ({ className, size = 24 }) => (
  <svg {...s(size)} className={className} aria-hidden="true">
    <circle cx="16" cy="16" r="13" fill="#2563EB" />
    <path d="M16 3A13 13 0 0 1 29 16A13 13 0 0 1 16 29V3Z" fill="#0EA5E9" fillOpacity="0.6" />
    <circle cx="16" cy="9.6" r="2.2" fill="#FFFFFF" />
    <rect x="13.8" y="13.8" width="4.4" height="10.2" rx="2.2" fill="#FFFFFF" />
  </svg>
);

export const FlatGlobeIcon: React.FC<FlatIconProps> = ({ className, size = 24 }) => (
  <svg {...s(size)} className={className} aria-hidden="true">
    <circle cx="16" cy="16" r="12.5" fill="#0284C7" />
    <path d="M9.5 6.8C12 5.4 15.5 6 16.5 8.5C17.2 10.3 15 11.4 13.8 12.6C12.3 14.1 14 15.6 12.4 17.5C10.9 19.3 8 18.2 7 16C6 13.6 6.4 8.6 9.5 6.8Z" fill="#10B981" />
    <path d="M19.8 11.5C22.2 11.1 24.8 12.8 25.4 15.2C26 17.8 24.5 21.5 22 23.1C20.2 24.2 18.8 22.8 18.8 20.5C18.8 18.4 16.8 17.4 17.3 14.8C17.6 13.2 18.4 11.8 19.8 11.5Z" fill="#34D399" />
    <ellipse cx="16" cy="16" rx="14.5" ry="5.5" transform="rotate(-22 16 16)" stroke="#00E5FF" strokeWidth="1.6" strokeOpacity="0.85" />
    <circle cx="28.3" cy="11.2" r="2.2" fill="#FDE68A" />
  </svg>
);

export const FlatCubeTwinIcon: React.FC<FlatIconProps> = ({ className, size = 24 }) => (
  <svg {...s(size)} className={className} aria-hidden="true">
    <path d="M16 3L28 9.6L16 16.2L4 9.6L16 3Z" fill="#F8FAFC" />
    <path d="M4 9.6L16 16.2V29L4 22.4V9.6Z" fill="#0284C7" />
    <path d="M28 9.6L16 16.2V29L28 22.4V9.6Z" fill="#00E5FF" />
    <path d="M16 16.2V29" stroke="#E0F2FE" strokeWidth="1.4" strokeOpacity="0.6" />
    <ellipse cx="16" cy="9.6" rx="4.2" ry="2.2" fill="#0EA5E9" fillOpacity="0.85" />
    <circle cx="16" cy="9.6" r="1.4" fill="#FFFFFF" />
  </svg>
);

export const FlatExplorerIcon: React.FC<FlatIconProps> = ({ className, size = 24 }) => (
  <svg {...s(size)} className={className} aria-hidden="true">
    <circle cx="16" cy="16" r="13" fill="#0F2942" stroke="#38BDF8" strokeWidth="2" />
    <circle cx="16" cy="16" r="9.8" fill="#071526" />
    <path d="M16 6.8L19.6 16L16 16L12.4 16L16 6.8Z" fill="#F43F5E" />
    <path d="M16 25.2L19.6 16L12.4 16L16 25.2Z" fill="#00E5FF" />
    <circle cx="16" cy="16" r="2.2" fill="#FFFFFF" />
  </svg>
);

export const FlatOceanIcon: React.FC<FlatIconProps> = ({ className, size = 24 }) => (
  <svg {...s(size)} className={className} aria-hidden="true">
    <rect x="3" y="3" width="26" height="26" rx="7" fill="#082038" />
    <path d="M3 16.5C7 13.5 11.5 19.5 16 16.5C20.5 13.5 25 19.5 29 16.5V22C29 25.9 25.9 29 22 29H10C6.1 29 3 25.9 3 22V16.5Z" fill="#0284C7" />
    <path d="M3 21.2C7.5 18.2 11.5 23.5 16 20.5C20.5 17.5 24.5 22.8 29 19.8V22C29 25.9 25.9 29 22 29H10C6.1 29 3 25.9 3 22V21.2Z" fill="#00E5FF" />
    <path d="M7.5 12C10 9.5 13 9.5 16 12C19 14.5 22 14.5 24.5 12" stroke="#2DD4BF" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="22.5" cy="8.2" r="2.1" fill="#FDE68A" />
  </svg>
);

export const FlatArIcon: React.FC<FlatIconProps> = ({ className, size = 24 }) => (
  <svg {...s(size)} className={className} aria-hidden="true">
    <rect x="3" y="3" width="26" height="26" rx="7" fill="#071C30" />
    <path d="M7 12V8.5C7 7.67 7.67 7 8.5 7H12" stroke="#00E5FF" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M25 12V8.5C25 7.67 24.33 7 23.5 7H20" stroke="#00E5FF" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M7 20V23.5C7 24.33 7.67 25 8.5 25H12" stroke="#2DD4BF" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M25 20V23.5C25 24.33 24.33 25 23.5 25H20" stroke="#2DD4BF" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M16 9.5L22 13L16 16.5L10 13L16 9.5Z" fill="#F2B729" />
    <path d="M10 13L16 16.5V22.5L10 19V13Z" fill="#0284C7" />
    <path d="M22 13L16 16.5V22.5L22 19V13Z" fill="#00E5FF" />
  </svg>
);
