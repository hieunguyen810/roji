/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  darkMode: "media", // respects OS dark mode preference
  theme: {
    extend: {
      fontFamily: {
        sans:  ["var(--font-noto-sans-jp)",  "system-ui", "sans-serif"],
        serif: ["var(--font-noto-serif-jp)", "serif"],
      },
      colors: {
        brand: {
          DEFAULT: "rgb(var(--color-brand) / <alpha-value>)",
          hover:   "rgb(var(--color-brand-hover) / <alpha-value>)",
          light:   "rgb(var(--color-brand-light) / <alpha-value>)",
        },
        border:  "rgb(var(--color-border) / <alpha-value>)",
        surface: "rgb(var(--color-surface) / <alpha-value>)",
        bg: {
          DEFAULT: "rgb(var(--color-bg) / <alpha-value>)",
          subtle:  "rgb(var(--color-bg-subtle) / <alpha-value>)",
        },
        fg: {
          DEFAULT: "rgb(var(--color-fg) / <alpha-value>)",
          muted:   "rgb(var(--color-fg-muted) / <alpha-value>)",
          subtle:  "rgb(var(--color-fg-subtle) / <alpha-value>)",
        },
        jlpt: {
          n1: "rgb(var(--color-n1) / <alpha-value>)",
          n2: "rgb(var(--color-n2) / <alpha-value>)",
          n3: "rgb(var(--color-n3) / <alpha-value>)",
          n4: "rgb(var(--color-n4) / <alpha-value>)",
          n5: "rgb(var(--color-n5) / <alpha-value>)",
        },
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-xl)",
      },
      boxShadow: {
        card:   "var(--shadow-card)",
        raised: "var(--shadow-raised)",
      },
      lineHeight: {
        ja: "1.9",
      },
      letterSpacing: {
        ja: "0.04em",
      },
    },
  },
  plugins: [],
};
