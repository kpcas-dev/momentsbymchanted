/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: { extend: { colors: { ink: '#080808', panel: '#171313', wine: '#7f1d1d', gold: '#d4af37', cream: '#f5e6c8', muted: '#a8a29e' }, boxShadow: { glow: '0 14px 45px rgba(127,29,29,.22)' } } },
  plugins: []
}
