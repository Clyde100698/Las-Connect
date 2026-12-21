const v = (name) => `rgb(var(--${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Atkinson Hyperlegible Next Variable"', 'system-ui', 'sans-serif'],
        display: ['"Gabarito Variable"', 'system-ui', 'sans-serif'],
      },
      colors: {
        page: v('page'),
        surface: v('surface'),
        sunken: v('sunken'),
        line: v('line'),
        field: v('field'),
        ink: v('ink'),
        muted: v('muted'),
        brand: { DEFAULT: v('brand'), ink: v('brand-ink'), text: v('brand-text'), soft: v('brand-soft') },
        gold: v('gold'),
        loom: v('loom'),
        danger: { DEFAULT: v('danger'), soft: v('danger-soft') },
        warn: { DEFAULT: v('warn'), soft: v('warn-soft') },
        ok: { DEFAULT: v('ok'), soft: v('ok-soft') },
        info: { DEFAULT: v('info'), soft: v('info-soft') },
      },
    },
  },
  plugins: [],
}
