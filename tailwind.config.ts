import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#FFFFFF',
        ink: '#00050D',
        surface: '#F5F5F5',
        accent: '#C46EA1',
        'accent-dark': '#5B1343',
        line: '#E8E8E8',
        success: '#27865B',
        warning: '#D99A32',
        error: '#D94B4B',
      },
      fontFamily: {
        sans: ['Manrope', 'Inter', 'sans-serif'],
      },
      boxShadow: {
        subtle: '0 1px 3px rgba(0,5,13,.06)',
      },
    },
  },
  plugins: [],
} satisfies Config
