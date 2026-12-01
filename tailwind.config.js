/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        tce: {
          maroon: '#810100',
          'maroon-dark': '#5E0808',
          'maroon-light': '#9E1B1A',
          'maroon-tint': '#FDF3F3',
          blue: '#002060',
          'blue-dark': '#102540',
          'blue-light': '#1E4080',
          'blue-tint': '#F0F4FA',
          green: '#1B6E41',
          'green-tint': '#ECFDF3',
          purple: '#5B3A82',
          'purple-tint': '#F5F1FA',
          surface: '#F7F7F5',
          card: '#FFFFFF',
          border: '#E2E4E8',
          charcoal: '#1F242D',
          muted: '#5A6270',
        },
      },
      fontFamily: {
        heading: ['Montserrat', 'system-ui', 'sans-serif'],
        sans: ['Roboto', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(16, 37, 64, 0.06), 0 1px 2px rgba(16, 37, 64, 0.04)',
        elevated: '0 8px 24px rgba(16, 37, 64, 0.09)',
      },
    },
  },
  plugins: [],
};
