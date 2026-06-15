/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        "surface-2": "var(--surface-2)",
        border: "var(--border)",
        "border-strong": "var(--border-strong)",
        text: "var(--text)",
        "text-2": "var(--text-2)",
        "text-3": "var(--text-3)",
        accent: "var(--accent)",
        "accent-soft": "var(--accent-soft)",
        "accent-text": "var(--accent-text)",
        "warn-bg": "var(--warn-bg)",
        "warn-text": "var(--warn-text)",
        "warn-border": "var(--warn-border)",
        "danger-bg": "var(--danger-bg)",
        "danger-text": "var(--danger-text)",
        "danger-border": "var(--danger-border)",
      },
      borderRadius: {
        DEFAULT: "var(--radius)",
        lg: "var(--radius-lg)",
      },
      boxShadow: {
        DEFAULT: "var(--shadow)",
        lg: "var(--shadow-lg)",
      },
      fontFamily: {
        sans: ["-apple-system", "BlinkMacSystemFont", '"Segoe UI"', "Inter", "system-ui", "sans-serif"],
        mono: ['"SF Mono"', "ui-monospace", '"Cascadia Code"', "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};
