/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        /* ── Semantic Design Tokens (CSS Variables) ───── */
        background: 'var(--background)',
        foreground: 'var(--foreground)',

        surface: {
          DEFAULT:   'var(--surface)',
          elevated:  'var(--surface-elevated)',
          subtle:    'var(--surface-subtle)',
          secondary: 'var(--surface-secondary, var(--surface-subtle))',
          sunken:    'var(--surface-sunken)',
          hover:     'var(--surface-hover, var(--surface-subtle))',
        },

        section: 'var(--surface-subtle)',

        /* ── Typography Tokens ───────────────────────── */
        heading: 'var(--foreground)',
        muted: {
          DEFAULT:    'var(--muted)',
          foreground: 'var(--muted-foreground)',
        },

        /* ── Border Tokens ───────────────────────────── */
        'default':        'var(--border)',
        'default-border': 'var(--border)',
        border: {
          DEFAULT: 'var(--border)',
          subtle:  'var(--border-subtle)',
          strong:  'var(--border-strong)',
        },

        /* ── Brand / Primary (Hex values so Tailwind slash opacity works seamlessly) ── */
        primary: {
          DEFAULT:    '#6558D3',
          hover:      '#5145BF',
          light:      '#EFEDFB',
          foreground: '#FFFFFF',
          50:  '#F6F5FC',
          100: '#EFEDFB',
          200: '#DCD8F5',
          300: '#C5BFF0',
          400: '#A69CE5',
          500: '#8274DC',
          600: '#6558D3',
          700: '#5145BF',
          800: '#443A9C',
          900: '#352D78',
        },
        accent: {
          DEFAULT: '#169A83',
          hover:   '#117D6B',
          light:   '#E7F6F2',
        },

        /* ── Semantic Status with Numeric Scales & Variable Light / Borders ── */
        success: {
          DEFAULT: '#10B981',
          50:      '#ECFDF5',
          100:     '#D1FAE5',
          200:     '#A7F3D0',
          300:     '#6EE7B7',
          400:     '#34D399',
          500:     '#10B981',
          600:     '#059669',
          700:     '#047857',
          light:   'var(--success-light)',
          border:  'var(--success-border)',
          text:    'var(--success-text)',
        },
        warning: {
          DEFAULT: '#F59E0B',
          50:      '#FFFBEB',
          100:     '#FEF3C7',
          200:     '#FDE68A',
          300:     '#FCD34D',
          400:     '#FBBF24',
          500:     '#F59E0B',
          600:     '#D97706',
          700:     '#B45309',
          light:   'var(--warning-light)',
          border:  'var(--warning-border)',
          text:    'var(--warning-text)',
        },
        danger: {
          DEFAULT: '#EF4444',
          50:      '#FEF2F2',
          100:     '#FEE2E2',
          200:     '#FECACA',
          300:     '#FCA5A5',
          400:     '#F87171',
          500:     '#EF4444',
          600:     '#DC2626',
          700:     '#B91C1C',
          light:   'var(--danger-light)',
          border:  'var(--danger-border)',
          text:    'var(--danger-text)',
        },
        info: {
          DEFAULT: '#3B82F6',
          50:      '#EFF6FF',
          100:     '#DBEAFE',
          200:     '#BFDBFE',
          300:     '#93C5FD',
          400:     '#60A5FA',
          500:     '#3B82F6',
          600:     '#2563EB',
          700:     '#1D4ED8',
          light:   'var(--info-light)',
          border:  'var(--info-border)',
          text:    'var(--info-text)',
        },

        /* ── Drilling Domain Status ──────────────────── */
        drill: {
          green:  '#10B981',
          yellow: '#EAB308',
          orange: '#F97316',
          red:    '#EF4444',
          cyan:   '#06B6D4',
        },
      },

      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Menlo', 'monospace'],
      },

      fontSize: {
        'display':       ['36px', { lineHeight: '44px', fontWeight: '800', letterSpacing: '-0.025em' }],
        'page-title':    ['28px', { lineHeight: '36px', fontWeight: '700', letterSpacing: '-0.02em' }],
        'section-title': ['20px', { lineHeight: '28px', fontWeight: '600', letterSpacing: '-0.015em' }],
        'card-title':    ['15px', { lineHeight: '22px', fontWeight: '600' }],
        'kpi-value':     ['28px', { lineHeight: '34px', fontWeight: '700', letterSpacing: '-0.02em' }],
        'kpi-label':     ['11px', { lineHeight: '16px', fontWeight: '600', letterSpacing: '0.05em' }],
        'caption':       ['12px', { lineHeight: '16px', fontWeight: '500' }],
      },

      boxShadow: {
        '2xs':       '0 1px 2px 0 rgba(0, 0, 0, 0.03)',
        'xs':        '0 1px 2px 0 rgba(0, 0, 0, 0.04)',
        'sm':        '0 1px 3px 0 rgba(0, 0, 0, 0.07), 0 1px 2px 0 rgba(0, 0, 0, 0.04)',
        'card':      '0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px -1px rgba(0, 0, 0, 0.05)',
        'card-hover':'0 8px 24px -4px rgba(0, 0, 0, 0.08), 0 4px 8px -2px rgba(0, 0, 0, 0.04)',
        'elevated':  '0 12px 32px -8px rgba(0, 0, 0, 0.12), 0 4px 12px -2px rgba(0, 0, 0, 0.06)',
        'modal':     '0 20px 48px -12px rgba(0, 0, 0, 0.18), 0 8px 24px -4px rgba(0, 0, 0, 0.1)',
      },

      borderRadius: {
        'xs':   '4px',
        'sm':   '6px',
        'md':   '8px',
        'lg':   '10px',
        'xl':   '14px',
        '2xl':  '18px',
        '3xl':  '24px',
        'card': '14px',
      },

      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in':    'fadeIn 150ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'scale-in':   'scaleIn 180ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'slide-down': 'slideDown 200ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'slide-up':   'slideUp 200ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
      },

      keyframes: {
        fadeIn: {
          '0%':   { opacity: '0' },
          '100%': { opacity: '1' },
        },
        scaleIn: {
          '0%':   { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        slideDown: {
          '0%':   { opacity: '0', transform: 'translateY(-6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideUp: {
          '0%':   { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
