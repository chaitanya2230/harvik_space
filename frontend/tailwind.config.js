/** @type {import('tailwindcss').config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "sans-serif"],
        mono: ["SF Mono", "monospace"],
      },
    },
  },
  plugins: [],
}