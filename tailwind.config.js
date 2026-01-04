/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: "#003366",
        cyan: "#00a8cc",
        lightbg: "#f8fafc",
      },
    },
  },
  plugins: [],
};
