import type { Config } from 'tailwindcss';

/**
 * Design tokens are defined once as CSS variables in app/globals.css
 * (HR Nexus palette) and re-used here so every component renders identically.
 */
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bg: 'var(--color-bg)',
        surface: 'var(--color-surface)',
        'surface-2': 'var(--color-surface-2)',
        border: 'var(--color-border)',
        text: 'var(--color-text)',
        'text-muted': 'var(--color-text-muted)',
        'text-faint': 'var(--color-text-faint)',
        primary: 'var(--color-primary)',
        'primary-hover': 'var(--color-primary-hover)',
        'on-primary': 'var(--color-on-primary)',
        'primary-soft': 'var(--color-primary-soft)',
        success: 'var(--color-success)',
        warning: 'var(--color-warning)',
        danger: 'var(--color-danger)',
        info: 'var(--color-info)',
        navy: 'var(--color-navy)',
        'navy-soft': 'var(--color-navy-soft)',
        cyan: 'var(--color-cyan)',
        'warn-soft': 'var(--color-warn-soft)',
        'info-soft': 'var(--color-info-soft)',
        'status-open': 'var(--color-status-open)',
        'status-progress': 'var(--color-status-progress)',
        'status-resolved': 'var(--color-status-resolved)',
        'status-closed': 'var(--color-status-closed)',
        'status-pending': 'var(--color-status-pending)',
      },
      fontFamily: {
        sans: ['"Inter Variable"', '"Noto Sans Devanagari Variable"', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        base: ['var(--fs-base)', '1.6'],
        sm: ['var(--fs-sm)', '1.55'],
        xs: ['var(--fs-xs)', '1.5'],
        lg: ['var(--fs-lg)', '1.6'],
        xl: ['var(--fs-xl)', '1.6'],
        '2xl': ['var(--fs-2xl)', '1.6'],
        '3xl': ['var(--fs-3xl)', '1.6'],
      },
      borderRadius: {
        DEFAULT: '12px',
        lg: '16px',
        xl: '1.25rem',
        '2xl': '1.5rem',
        '3xl': '1.75rem',
      },
      boxShadow: {
        DEFAULT: '0 10px 30px -18px rgba(15, 23, 42, 0.28)',
        md: '0 12px 28px -16px rgba(15, 23, 42, 0.28)',
        lift: '0 18px 40px -20px rgba(15, 23, 42, 0.32)',
        primary: '0 10px 22px -12px rgba(47, 107, 255, 0.7)',
        inner: 'inset 0 1px 2px rgba(15, 23, 42, 0.04)',
      },
      backgroundImage: {
        'gradient-primary': 'var(--gradient-primary)',
        'gradient-hero': 'var(--gradient-hero)',
        'gradient-soft': 'var(--gradient-soft)',
        'gradient-warm': 'var(--gradient-warm)',
        'gradient-pipeline': 'var(--gradient-pipeline)',
      },
    },
  },
  plugins: [],
} satisfies Config;
