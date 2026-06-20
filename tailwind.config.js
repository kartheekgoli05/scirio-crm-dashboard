/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['DM Sans', 'sans-serif'],
        playfair: ['"Playfair Display"', 'serif'],
      },
      colors: {
        brand: {
          teal: '#0ea5e9',
          amber: '#f59e0b',
          emerald: '#10b981',
        },
      },
      boxShadow: {
        'teal-glow': '0 0 20px rgba(14,165,233,0.25)',
        'teal-glow-lg': '0 0 30px rgba(14,165,233,0.35)',
      },
    },
  },
  plugins: [],
}
