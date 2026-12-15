/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        gh: {
          canvas: "rgb(var(--c-canvas) / <alpha-value>)",
          surface: "rgb(var(--c-surface) / <alpha-value>)",
          well: "var(--bg-well)",
          border: "var(--border-glass)",
          borderStrong: "var(--border-glass-strong)",
          text: "rgb(var(--c-text) / <alpha-value>)",
          muted: "rgb(var(--c-muted) / <alpha-value>)",
          subtle: "rgb(var(--c-subtle) / <alpha-value>)",
          blue: "rgb(var(--c-brand) / <alpha-value>)",
          orange: "rgb(var(--c-orange) / <alpha-value>)",
          green: "rgb(var(--c-green) / <alpha-value>)",
          amber: "rgb(var(--c-amber) / <alpha-value>)",
          purple: "rgb(var(--c-purple) / <alpha-value>)",
          red: "rgb(var(--c-red) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: ["Plus Jakarta Sans", "Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
