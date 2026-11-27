import type { Config } from "tailwindcss";
const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        truck: {
          navy: "#1e3a5f",
          "navy-light": "#2d5494",
          steel: "#6b7280",
          orange: "#f97316",
          "orange-dark": "#ea6c0a",
          green: "#22c55e",
          "green-dark": "#16a34a",
        },
      },
      animation: {
        "pulse-green": "pulse 1.5s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      },
    },
  },
  plugins: [],
};
export default config;
