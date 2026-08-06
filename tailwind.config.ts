import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        base: "rgb(var(--surface-base) / <alpha-value>)",
        raised: "rgb(var(--surface-raised) / <alpha-value>)",
        overlay: "rgb(var(--surface-overlay) / <alpha-value>)",
        ink: "rgb(var(--text-primary) / <alpha-value>)",
        mute: "rgb(var(--text-secondary) / <alpha-value>)",
        hairline: "rgb(var(--hairline) / <alpha-value>)",
        accent: "rgb(var(--accent) / <alpha-value>)",
        low: "rgb(var(--range-low) / <alpha-value>)",
        inrange: "rgb(var(--range-in) / <alpha-value>)",
        high: "rgb(var(--range-high) / <alpha-value>)",
        data: "rgb(var(--data-neutral) / <alpha-value>)"
      },
      borderRadius: { card: "16px", sheet: "24px" },
      boxShadow: {
        soft: "0 2px 8px rgb(0 0 0 / 0.06), 0 8px 24px rgb(0 0 0 / 0.08)",
        softlg: "0 4px 12px rgb(0 0 0 / 0.08), 0 16px 40px rgb(0 0 0 / 0.14)",
        fab: "0 6px 16px rgb(var(--accent) / 0.35), 0 2px 6px rgb(0 0 0 / 0.25)"
      },
      fontSize: {
        display: ["3.25rem", { lineHeight: "1.05", letterSpacing: "-0.02em", fontWeight: "600" }],
        title: ["1.75rem", { lineHeight: "1.15", letterSpacing: "-0.01em", fontWeight: "600" }],
        headline: ["1.0625rem", { lineHeight: "1.3", fontWeight: "600" }]
      },
      keyframes: {
        rise: { from: { opacity: "0", transform: "translateY(10px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "sheet-up": { from: { transform: "translateY(100%)" }, to: { transform: "translateY(0)" } },
        "pop": { "0%": { transform: "scale(0.9)", opacity: "0" }, "70%": { transform: "scale(1.03)" }, "100%": { transform: "scale(1)", opacity: "1" } },
        "pulse-ring": { "0%": { boxShadow: "0 0 0 0 rgb(var(--accent) / 0.45)" }, "100%": { boxShadow: "0 0 0 14px rgb(var(--accent) / 0)" } },
        shimmer: { from: { backgroundPosition: "200% 0" }, to: { backgroundPosition: "-200% 0" } }
      },
      animation: {
        rise: "rise 0.45s cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-in": "fade-in 0.25s ease-out both",
        "sheet-up": "sheet-up 0.38s cubic-bezier(0.22, 1, 0.36, 1) both",
        pop: "pop 0.35s cubic-bezier(0.22, 1, 0.36, 1) both",
        "pulse-ring": "pulse-ring 2.6s ease-out infinite",
        shimmer: "shimmer 1.4s linear infinite"
      }
    }
  },
  plugins: []
};
export default config;
