/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#e7ecf5',
          100: '#c3cfe6',
          200: '#9bb0d5',
          300: '#7390c3',
          400: '#5579b6',
          500: '#3762a9',
          600: '#2f5a9f',
          700: '#244f93',
          800: '#1a4487',
          900: '#0d3270',
          950: '#091e47',
        },
        drill: {
          green: '#22c55e',
          yellow: '#eab308',
          orange: '#f97316',
          red: '#ef4444',
          cyan: '#06b6d4',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
};
