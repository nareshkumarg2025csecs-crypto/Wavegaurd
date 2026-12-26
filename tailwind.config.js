/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#F7F9FC',
        surface: '#FFFFFF',
        primary: {
          DEFAULT: '#1769D2',
          hover: '#1256B0',
          light: '#EBF3FD',
        },
        heading: '#142B4A',
        body: '#52647A',
        muted: '#7B8CA1',
        border: '#E5EBF3',
        success: {
          DEFAULT: '#159B72',
          light: '#E8F7F2',
        },
        warning: {
          DEFAULT: '#E6A23C',
          light: '#FDF5E7',
        },
        danger: {
          DEFAULT: '#E05252',
          light: '#FCECEC',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        heading: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(20, 43, 74, 0.04), 0 1px 2px -1px rgba(20, 43, 74, 0.03)',
        soft: '0 4px 16px -2px rgba(20, 43, 74, 0.06)',
      },
    },
  },
  plugins: [],
};
