import colors from 'tailwindcss/colors';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      // Use as bg-status-approved, text-status-rejected, border-status-atRisk/50, ...
      colors: {
        brand: colors.blue,
        status: {
          approved: colors.green[600],
          inspection: colors.amber[500],
          rejected: colors.red[600],
          notStarted: colors.slate[300],
          draft: colors.gray[500],
          atRisk: colors.purple[600],
        },
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'Arial', 'sans-serif'],
      },
    },
  },
};
