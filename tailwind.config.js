/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["DM Sans", "sans-serif"],
        display: ["Space Grotesk", "sans-serif"],
      },
      colors: {
        ink: "#090b10",
        panel: "#10141d",
        line: "#202735",
        muted: "#8792a5",
        accent: "#a3e635",
      },
      boxShadow: {
        glow: "0 0 40px rgba(163,230,53,.12)",
      },
    },
  },
  plugins: [],
};