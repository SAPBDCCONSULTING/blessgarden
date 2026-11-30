import type { Config } from 'tailwindcss';

/**
 * Design tokens (BRD section 18.2) are defined once as CSS variables in
 * src/styles/globals.css and re-used here so that every component renders
 * identically across modules.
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
        DEFAULT: '8px',
        lg: '12px',
      },
      boxShadow: {
        DEFAULT: '0 1px 3px rgba(20, 24, 22, 0.06), 0 1px 2px rgba(20, 24, 22, 0.04)',
        md: '0 4px 14px rgba(20, 24, 22, 0.08)',
        lift: '0 10px 30px rgba(20, 24, 22, 0.10)',
        primary: '0 8px 20px rgba(47, 107, 79, 0.22)',
      },
      backgroundImage: {
        'gradient-primary': 'var(--gradient-primary)',
        'gradient-hero': 'var(--gradient-hero)',
        'gradient-soft': 'var(--gradient-soft)',
        'gradient-warm': 'var(--gradient-warm)',
      },
    },
  },
  plugins: [],
} satisfies Config;
