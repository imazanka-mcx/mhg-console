import type { Config } from 'tailwindcss';

/* ---------------------------------------------------------------------------
   Corporate Console — Signal tokens, inherited from Inspire (its docs/23).

   Same house, same rule: the chrome is achromatic, and color is spent only
   where it carries meaning. Anything colored is worth looking at.

   Two deliberate differences from Inspire's copy:
     - `room` is absent. Room status is the PMS's highest-frequency color
       surface and means nothing above property (docs/01 §1.1).
     - `status` is added. The registry's own vocabulary — a code is pipeline,
       active or retired — and those are the states this app exists to show.
--------------------------------------------------------------------------- */

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        /* --- neutral: Linen ----------------------------------------------
           Brand guide v1.0 §08 "Linen neutral". Still overrides Tailwind's
           slate on purpose (same reason as before: ~1,400 `slate-*` usages
           retune here instead of file by file). Graphite is gone; the
           neutrals are warm now. 0 and 150 are the guide's in-between steps.
             slate-50  = bg-page      slate-100 = bg-sunken (the Linen)
             slate-200 = border       slate-500 = border-strong
             slate-600 = ink-muted    slate-900 = ink */
        slate: {
          0: "#ffffff",
          50: "#faf6f0",
          100: "#f4eadc",
          150: "#efe7db",
          200: "#e5ddd1",
          300: "#cfcac2",
          400: "#a9a49c",
          500: "#847f78",
          600: "#67625c",
          700: "#4e4a43",
          800: "#36322c",
          900: "#231f19",
          950: "#15110c",
        },

        /* --- brand ramps, exactly as the guide names them ----------------
           Use these for brand surfaces (login, empty states, report covers).
           `gold` is a FILL: never text on a light ground (1.8:1 on Linen).
           When gold must be read, use `gold-800` (#715A2F, guide "ink-gold").
           Never on chips, room cards, alerts or row highlights — gold sits
           next to `warning` on the wheel and must not read as a status. */
        teal: {
          50: "#f1f8f9",
          100: "#e7eeef",
          200: "#d3ddde",
          300: "#b1c1c3",
          400: "#8da3a5",
          500: "#6b8689",
          600: "#4d6d70",
          700: "#33575a",
          800: "#1d4549",
          900: "#0e3134",
          950: "#021f22",
        },
        gold: {
          50: "#fff7eb",
          100: "#ffeed1",
          200: "#ffdea5",
          300: "#f0cb89",
          400: "#dfb770",
          500: "#d2a95e",
          600: "#af8c4d",
          700: "#8f723e",
          800: "#715a2f",
          900: "#59441c",
          950: "#432f03",
        },
        linen: "#f4eadc",

        /* --- application chrome: the Spruce nav (guide §08 nav-*) -------- */
        nav: {
          DEFAULT: "#0e3134",
          hover: "#1d4549",
          rule: "#33575a",
          ink: "#f4eadc",
          dim: "#b1c1c3",
          /* Key Gold — the active-item marker. A fill on dark, so legal. */
          marker: "#d2a95e",
          /* Gold as text on the dark nav (guide dark "ink-gold"). */
          accent: "#dfb770",
        },

        /* --- interactive: Spruce ------------------------------------------
           Keyed by ROLE, not by the teal ramp's numbers, so the ~400 existing
           `brand-*` usages land on the guide's tokens without a sweep:
             brand-600 = bg-brand / ink-brand  #1D4549  (primary button, links)
             brand-700 = bg-brand-hover        #0E3134
             brand-500 = focus-ring            #4D6D70
           i.e. brand-N is NOT teal-N. Primary action is still "one Spruce
           button per view". */
        brand: {
          50: "#f1f8f9",
          100: "#e7eeef",
          200: "#d3ddde",
          300: "#b1c1c3",
          400: "#8da3a5",
          500: "#4d6d70",
          600: "#1d4549",
          700: "#0e3134",
          800: "#0e3134",
          900: "#021f22",
        },

        /* state — never decoration */
        success: {
          50: '#ecf7f2',
          100: '#d2ece1',
          200: '#a9dac7',
          300: '#74c2a6',
          400: '#34a382',
          500: '#0e8a68',
          600: '#08795a',
          700: '#06654b',
          800: '#06503c',
          900: '#053f30',
        },
        warning: {
          50: '#fdf6e7',
          100: '#f9eac6',
          200: '#f0d28d',
          300: '#e3b554',
          400: '#cf9722',
          500: '#ae7a05',
          600: '#8a5f00',
          700: '#744f00',
          800: '#5d3f00',
          900: '#4a3200',
        },
        danger: {
          50: '#fdf0ef',
          100: '#fadcd9',
          200: '#f4bab5',
          300: '#ea8e86',
          400: '#dc5a50',
          500: '#cc3a30',
          600: '#be2f26',
          700: '#a0241d',
          800: '#7f1d17',
          900: '#661813',
        },
        accent: {
          50: '#f3effb',
          100: '#e7def7',
          200: '#cfbeef',
          300: '#b098e3',
          400: '#8d6ed4',
          500: '#7856cb',
          600: '#6d4ac4',
          700: '#57399e',
          800: '#452e7d',
          900: '#372563',
        },

        /* registry lifecycle. Separated by weight, not hue: active is the one
           saturated state because it is the one that means a hotel is open.
           Retired is quiet on purpose — it is still claimed (G3), but it is
           history, and history should not compete with the live portfolio. */
        status: {
          pipeline: '#ae7a05',
          active: '#08795a',
          retired: '#6f7681',
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-work-sans)", "var(--font-inter)", "ui-sans-serif", "sans-serif"],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
