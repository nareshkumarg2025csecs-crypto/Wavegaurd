/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class', '[data-theme="dark"]'],
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Dual-theme semantic palette backed by CSS RGB variables (Dark Abyss + Coastal Daylight)
        bg: 'rgb(var(--wg-bg) / <alpha-value>)',
        surface: 'rgb(var(--wg-surface) / <alpha-value>)',
        'surface-2': 'rgb(var(--wg-surface-2) / <alpha-value>)',
        primary: {
          DEFAULT: 'rgb(var(--wg-primary) / <alpha-value>)',
          hover: 'rgb(var(--wg-primary-hover) / <alpha-value>)',
          light: 'var(--wg-primary-light)',
        },
        cyan: {
          DEFAULT: 'rgb(var(--wg-cyan) / <alpha-value>)',
          light: 'var(--wg-cyan-light)',
        },
        ocean: {
          DEFAULT: 'rgb(var(--wg-ocean) / <alpha-value>)',
          royal: '#3B82F6',
          indigo: '#A78BFA',
        },
        heading: 'rgb(var(--wg-heading) / <alpha-value>)',
        body: 'rgb(var(--wg-body) / <alpha-value>)',
        muted: 'rgb(var(--wg-muted) / <alpha-value>)',
        border: 'rgb(var(--wg-border) / <alpha-value>)',
        success: {
          DEFAULT: 'rgb(var(--wg-success) / <alpha-value>)',
          light: 'var(--wg-success-light)',
        },
        warning: {
          DEFAULT: 'rgb(var(--wg-warning) / <alpha-value>)',
          light: 'var(--wg-warning-light)',
        },
        danger: {
          DEFAULT: 'rgb(var(--wg-danger) / <alpha-value>)',
          light: 'var(--wg-danger-light)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        heading: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: 'var(--wg-shadow-card)',
        soft: 'var(--wg-shadow-soft)',
        glow: 'var(--wg-shadow-glow)',
      },
    },
  },
  plugins: [],
};
