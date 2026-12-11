/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#0057ff',
        secondary: '#00b7d7',
        renvora: {
          blue: '#0057ff',
          deep: '#0662cb',
          cyan: '#00b7d7',
          navy: '#0f172a',
          slate: '#475569',
          surface: '#f8faff',
        },
      },
    },
  },
  plugins: [],
}
