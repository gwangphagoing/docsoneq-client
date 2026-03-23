/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#0A84FF',
        background: '#FAF9F8',
        chatBg: '#F3F2F1'
      }
    },
  },
  plugins: [require("tailwindcss-animate")],
}
