/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Blended 4-Theme Ocean Abyss Palette (Theme 1 anchor + Themes 2/3/4 accents)
        bg: '#030812',
        surface: '#07111F',
        'surface-2': '#0B1829',
        primary: {
          DEFAULT: '#00E5FF', // Electric / Sonar Cyan (Themes 1 & 4)
          hover: '#06B6D4',   // Lagoon Aqua (Theme 3)
          light: 'rgba(0, 229, 255, 0.14)',
        },
        cyan: {
          DEFAULT: '#38BDF8', // Arctic Sky Blue (Theme 2)
          light: 'rgba(56, 189, 248, 0.15)',
        },
        ocean: {
          DEFAULT: '#0EA5E9', // Deep Ocean Blue (Theme 1)
          royal: '#3B82F6',   // Trench Royal Blue (Theme 3)
          indigo: '#A78BFA',  // Deep Current Indigo (Theme 4)
        },
        heading: '#FFFFFF',
        body: '#E2E8F0',
        muted: '#94A3B8',
        border: '#173049',
        success: {
          DEFAULT: '#2DD4BF', // Seafoam Teal / Sea Glass Mint (Themes 1 & 3)
          light: 'rgba(45, 212, 191, 0.15)',
        },
        warning: {
          DEFAULT: '#F59E0B', // Lighthouse Amber (Theme 2)
          light: 'rgba(245, 158, 11, 0.16)',
        },
        danger: {
          DEFAULT: '#EF4444',
          light: 'rgba(239, 68, 68, 0.17)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        heading: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 12px 34px -12px rgba(0, 4, 14, 0.9), inset 0 1px 0 rgba(125, 211, 252, 0.09)',
        soft: '0 18px 44px -12px rgba(0, 4, 14, 0.95), 0 0 0 1px rgba(0, 229, 255, 0.25)',
        glow: '0 0 24px -4px rgba(0, 229, 255, 0.55)',
      },
    },
  },
  plugins: [],
};
