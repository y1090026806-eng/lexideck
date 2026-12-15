/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#172033',
        chalk: '#f7f5ef',
        brand: {
          DEFAULT: '#2563eb',
          soft: '#dbeafe',
        },
      },
      fontFamily: {
        sans: [
          '"Segoe UI"',
          '"Microsoft YaHei"',
          '"PingFang SC"',
          'system-ui',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};
