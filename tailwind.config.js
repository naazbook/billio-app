/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#09090B',
        charcoal: '#141417',
        sheet: '#FFFFFF',
        row: '#F4F4F5',
        ink: '#111111',
        status: {
          approved: '#22C55E',
          pending: '#F59E0B',
          blocked: '#EF4444',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      borderRadius: {
        sheet: '32px',
      },
    },
  },
  plugins: [],
};
