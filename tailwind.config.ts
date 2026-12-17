import type { Config } from 'tailwindcss';

/* ---------------------------------------------------------------------------
   Corporate Console — Signal tokens. Structure inherited from Inspire (its
   docs/23); the colors are the Console's own Navy on Sky (2026-12-17).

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
        /* --- neutral: Sky ------------------------------------------------
           Console's own palette (Maz, 2026-12-17): deep navy chrome around a
           soft, pale baby-blue working area. Each app keeps its own colors:
           Inspire is Spruce/Key Gold/Linen, InspiredREV is Iris/Rose on Blush,
           the Console is Navy on Sky. Never mix them.
           Still overrides Tailwind's slate on purpose, so every `slate-*`
           usage retunes here instead of file by file. Cool blue-greys:
             slate-50  = bg-page (the Sky)   slate-100 = bg-sunken
             slate-200 = border              slate-500 = border-strong
             slate-600 = ink-muted           slate-900 = ink
           Cards stay white, so they lift off the Sky. */
        slate: {
          0: "#ffffff",
          50: "#eef5fc",
          100: "#e1ecf8",
          150: "#d8e5f3",
          200: "#cddbea",
          300: "#b1c2d6",
          400: "#8a9cb3",
          500: "#586c86",
          600: "#4a5c74",
          700: "#38485d",
          800: "#263447",
          900: "#142235",
          950: "#0a1424",
        },

        /* --- MHG mark ----------------------------------------------------
           The monogram's gold arc (docs/02): gold-500 on navy, gold-600 on
           white or Sky. A FILL: never text on a light ground. When gold must
           be read, use `gold-800`. Not a status color, and nowhere in the
           Console but the mark. */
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

        /* --- application chrome: the Navy nav -----------------------------
           #0B2545 is deliberately bluer than InspiredREV's Midnight (#1E174D,
           an indigo) so the two rails never read as the same app. It is also
           MHG Navy, the letters of the redrawn monogram (docs/02): the rail
           carries the reversed mark, white letters and the gold-500 arc. */
        nav: {
          DEFAULT: "#0b2545",
          hover: "#15345e",
          rule: "#23436f",
          ink: "#eef5fc",
          dim: "#a9bdd6",
          /* Baby blue — the active-item marker, the Sky carried into the rail. */
          marker: "#8ec5f2",
          accent: "#a9d4f5",
        },

        /* --- interactive: Navy blue ----------------------------------------
           Keyed by ROLE, as before, so the existing `brand-*` usages land
           without a sweep:
             brand-600 = primary button / links  #1C4F96  (white on it 8.0:1,
                                                           on the Sky 7.3:1)
             brand-700 = button hover            #143C75
             brand-500 = focus ring              #2F6FBD
           Primary action is still "one blue button per view". */
        brand: {
          50: "#eef5fd",
          100: "#dceafa",
          200: "#bcd6f3",
          300: "#8fb8e6",
          400: "#5e94d4",
          500: "#2f6fbd",
          600: "#1c4f96",
          700: "#143c75",
          800: "#0f2f5c",
          900: "#0b2545",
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
