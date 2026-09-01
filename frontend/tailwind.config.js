/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        /* ── Brand / Primary ─────────────────────────── */
        primary: {
          DEFAULT: '#2563EB',
          hover:   '#1D4ED8',
          light:   '#DBEAFE',
          50:      '#EFF6FF',
          100:     '#DBEAFE',
          200:     '#BFDBFE',
          300:     '#93C5FD',
          400:     '#60A5FA',
          500:     '#3B82F6',
          600:     '#2563EB',
          700:     '#1D4ED8',
          800:     '#1E40AF',
          900:     '#1E3A8A',
        },
        accent: {
          DEFAULT: '#0EA5E9',
          hover:   '#0284C7',
          light:   '#E0F2FE',
        },

        /* ── Surfaces ────────────────────────────────── */
        surface:  '#F8FAFC',
        section:  '#EFF6FF',

        /* ── Text ────────────────────────────────────── */
        heading:  '#0F172A',
        muted:    '#64748B',

        /* ── Borders ─────────────────────────────────── */
        'default-border': '#E2E8F0',

        /* ── Semantic Status ─────────────────────────── */
        success: {
          DEFAULT: '#22C55E',
          light:   '#F0FDF4',
          border:  '#BBF7D0',
          text:    '#16A34A',
        },
        warning: {
          DEFAULT: '#F59E0B',
          light:   '#FFFBEB',
          border:  '#FDE68A',
          text:    '#D97706',
        },
        danger: {
          DEFAULT: '#EF4444',
          light:   '#FEF2F2',
          border:  '#FECACA',
          text:    '#DC2626',
        },
        info: {
          DEFAULT: '#2563EB',
          light:   '#EFF6FF',
          border:  '#BFDBFE',
          text:    '#2563EB',
        },

        /* ── Drilling Status (kept from original) ───── */
        drill: {
          green:  '#22C55E',
          yellow: '#EAB308',
          orange: '#F97316',
          red:    '#EF4444',
          cyan:   '#0EA5E9',
        },
      },

      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },

      fontSize: {
        'page-title': ['30px', { lineHeight: '36px', fontWeight: '700' }],
        'section-title': ['20px', { lineHeight: '28px', fontWeight: '600' }],
        'card-title': ['16px', { lineHeight: '24px', fontWeight: '600' }],
        'kpi-value': ['28px', { lineHeight: '34px', fontWeight: '700' }],
        'kpi-label': ['12px', { lineHeight: '16px', fontWeight: '500' }],
        'caption': ['12px', { lineHeight: '16px', fontWeight: '500' }],
      },

      boxShadow: {
        'xs':    '0 1px 2px rgba(0, 0, 0, 0.05)',
        'card':  '0 1px 3px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.04)',
        'hover': '0 4px 6px -1px rgba(0, 0, 0, 0.08), 0 2px 4px -2px rgba(0, 0, 0, 0.05)',
        'modal': '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.08)',
      },

      borderRadius: {
        'card': '12px',
      },

      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
};
