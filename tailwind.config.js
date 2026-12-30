/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#0b1613',
          900: '#10201b',
          800: '#183029',
          700: '#27463c',
          600: '#3a5e52',
          500: '#57786c',
          400: '#829b91',
          300: '#b3c4bd',
          200: '#d5dfda',
          100: '#eaf0ed',
          50: '#f5f8f6',
        },
        brand: {
          950: '#071812',
          900: '#0b2119',
          800: '#0f3024',
          700: '#154534',
          600: '#1d6048',
          500: '#277e5f',
          400: '#3ea47f',
          300: '#6fcca6',
          200: '#a4e8ca',
          100: '#d4f7e6',
          50: '#effcf5',
        },
        paper: '#f2f3ee',
        surface: '#ffffff',
        line: '#e1e5dd',
        amber: {
          400: '#f6b454',
          500: '#ec9a2f',
          600: '#cc7a17',
        },
        coral: '#f0795c',
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          'sans-serif',
        ],
        mono: [
          '"JetBrains Mono"',
          '"Cascadia Code"',
          '"SFMono-Regular"',
          'Consolas',
          '"Liberation Mono"',
          'monospace',
        ],
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 32, 27, 0.04), 0 10px 30px -18px rgba(15, 32, 27, 0.22)',
        lift: '0 2px 4px rgba(7, 24, 18, 0.06), 0 24px 48px -20px rgba(7, 24, 18, 0.38)',
        glow: '0 0 0 1px rgba(62, 164, 127, 0.25), 0 8px 30px -8px rgba(39, 126, 95, 0.55)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        'float-slow': {
          '0%, 100%': { transform: 'translateY(0) rotate(-2deg)' },
          '50%': { transform: 'translateY(-6px) rotate(-1deg)' },
        },
        'pulse-dot': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.55', transform: 'scale(0.82)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-400px 0' },
          '100%': { backgroundPosition: '400px 0' },
        },
        'bar-grow': {
          '0%': { transform: 'scaleY(0.2)', opacity: '0.4' },
          '100%': { transform: 'scaleY(1)', opacity: '1' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.5s cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fade-in 0.25s ease-out both',
        float: 'float 6s ease-in-out infinite',
        'float-slow': 'float-slow 8s ease-in-out infinite',
        'pulse-dot': 'pulse-dot 2.2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};