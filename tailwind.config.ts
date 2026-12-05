import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
    "./utils/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Unified MediRelay Colour Theme (shared by Patient & Healthcare Provider Portals)
        primary: {
          DEFAULT: "#173B67", // Navy Blue
          container: "#EAF3FC", // Light Blue Accent
          50: "#F5F9FE",
          100: "#EAF3FC",
          200: "#DCE7F2",
          300: "#9EC5EB",
          400: "#549BE0",
          500: "#2878C8", // Blue
          600: "#2878C8", // Blue
          700: "#173B67", // Navy Blue
          800: "#122F53",
          900: "#0D233E",
        },
        "on-primary": "#FFFFFF",
        "on-primary-container": "#173B67",
        secondary: {
          DEFAULT: "#2878C8", // Blue
          container: "#EAF3FC",
        },
        accent: {
          DEFAULT: "#2878C8",
          50: "#EAF3FC",
          100: "#D7E9FA",
          200: "#DCE7F2",
          300: "#9EC5EB",
          400: "#2878C8",
          500: "#2878C8",
          600: "#2878C8",
          700: "#173B67",
          800: "#122F53",
          900: "#172B45",
        },
        "on-secondary": "#FFFFFF",
        "on-secondary-container": "#173B67",
        "light-surface": "#FFFFFF", // Main background & Cards
        "light-surface-container-low": "#F5F9FE", // Secondary background
        "light-surface-container": "#EAF3FC", // Accent surface
        "light-surface-container-high": "#DCE7F2", // Borders / Subtle container
        "light-on-surface": "#172B45", // Primary text (Dark Navy)
        "light-on-surface-variant": "#64748B", // Secondary text (Grey)
        "light-outline": "#DCE7F2", // Light Blue Grey Border
        success: {
          DEFAULT: "#1E8E3E",
          container: "#E6F4EA",
          50: "#f0fdf4",
          100: "#dcfce7",
          200: "#bbf7d0",
          500: "#1E8E3E",
          600: "#16a34a",
          700: "#15803d",
        },
        "on-success": "#FFFFFF",
        "on-success-container": "#137333",
        warning: {
          DEFAULT: "#D97706",
          container: "#FEF3C7",
          50: "#fffbeb",
          100: "#fef3c7",
          200: "#fde68a",
          500: "#D97706",
          600: "#d97706",
          700: "#b45309",
        },
        "on-warning": "#FFFFFF",
        "on-warning-container": "#B45309",
        error: {
          DEFAULT: "#D93025",
          container: "#FCE8E6",
          50: "#fef2f2",
          100: "#fee2e2",
          200: "#fecaca",
          400: "#f87171",
          500: "#D93025",
          600: "#dc2626",
          700: "#b91c1c",
        },
        "on-error": "#FFFFFF",
        "on-error-container": "#C5221F",
      },
      fontFamily: {
        headline: ["'Plus Jakarta Sans'", "sans-serif"],
        body: ["'Inter'", "sans-serif"],
        sans: ["'Inter'", "system-ui", "-apple-system", "sans-serif"],
        mono: ["'JetBrains Mono'", "monospace"],
      },
      borderRadius: {
        sm: "0.375rem",
        md: "0.75rem",
        lg: "1rem",
        xl: "1.25rem",
        xl2: "1.25rem",
        full: "9999px",
      },
      boxShadow: {
        xs: "0 1px 2px 0 rgba(23, 43, 69, 0.04)",
        sm: "0 1px 2px 0 rgba(23, 43, 69, 0.05)",
        md: "0 4px 12px -2px rgba(23, 59, 103, 0.08), 0 2px 6px -2px rgba(23, 59, 103, 0.04)",
        lg: "0 10px 24px -4px rgba(23, 59, 103, 0.10), 0 4px 8px -2px rgba(23, 59, 103, 0.04)",
        card: "0 1px 3px 0 rgb(23 43 69 / 0.06), 0 1px 2px -1px rgb(23 43 69 / 0.05)",
        "card-hover": "0 10px 30px -10px rgb(40 120 200 / 0.18)",
      },
      animation: {
        "fade-in": "fadeIn 0.4s ease-out",
        "slide-up": "slideUp 0.4s ease-out",
        "scale-in": "scaleIn 0.3s ease-out",
        "pulse-soft": "pulseSoft 2s ease-in-out infinite",
      },
      keyframes: {
        fadeIn: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        slideUp: { "0%": { opacity: "0", transform: "translateY(12px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
        scaleIn: { "0%": { opacity: "0", transform: "scale(0.95)" }, "100%": { opacity: "1", transform: "scale(1)" } },
        pulseSoft: { "0%,100%": { opacity: "1" }, "50%": { opacity: "0.6" } },
      },
    },
  },
  plugins: [],
};

export default config;
