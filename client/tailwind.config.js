/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#241044',       // Royal Purple: Primary brand, sidebar, strong headings
          secondary: '#7655D9',     // Indigo / Violet: Primary buttons, active nav, links
          accent: '#A78BFA',        // Soft Violet: Highlights, selected states, subtle accents
          bg: '#F5F3FF',            // Lavender White: Main application background
          surface: '#FFFFFF',       // White: Cards, forms, modals, tables
          text: '#25213A',          // Deep Charcoal: Main text and labels
        },
        semantic: {
          success: '#16A34A',       // Emerald: Successful actions and passed status
          warning: '#D97706',       // Amber: Warnings and pending states
          danger: '#DC2626',        // Red: Errors, rejected states, destructive actions
          rating: '#FBBF24',        // Gold: Stars and score highlights
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
