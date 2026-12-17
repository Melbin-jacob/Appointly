/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['var(--font-playfair)', 'Georgia', 'serif'],
        body:     ['var(--font-dm-sans)', 'system-ui', 'sans-serif'],
        mono:     ['var(--font-dm-mono)', 'monospace'],
      },
      colors: {
        ink:       '#0A0A0F',
        canvas:    '#F7F5F0',
        parchment: '#EDE9E0',
        gold:      '#C9A84C',
        'gold-light': '#E8C97A',
        'gold-dark':  '#9B7A2F',
        slate:     '#1C1C28',
        mist:      '#8585A0',
        'mist-light': '#B5B5C8',
        coral:     '#E8745A',
        sage:      '#4A9E7A',
        lavender:  '#7C6FF7',
      },
      animation: {
        'fade-up':    'fadeUp 0.6s ease forwards',
        'fade-in':    'fadeIn 0.4s ease forwards',
        'shimmer':    'shimmer 2s infinite',
        'pulse-gold': 'pulseGold 2s ease-in-out infinite',
      },
      keyframes: {
        fadeUp:    { from: { opacity: '0', transform: 'translateY(16px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        fadeIn:    { from: { opacity: '0' }, to: { opacity: '1' } },
        shimmer:   { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
        pulseGold: { '0%,100%': { boxShadow: '0 0 0 0 rgba(201,168,76,0)' }, '50%': { boxShadow: '0 0 0 8px rgba(201,168,76,0.15)' } },
      },
      boxShadow: {
        luxury: '0 8px 40px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.06)',
        gold:   '0 4px 24px rgba(201,168,76,0.25)',
      },
    },
  },
  plugins: [],
};
