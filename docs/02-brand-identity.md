# 02 · Brand identity, Edition 1: the MHG monogram on Navy on Sky

**Status:** applied 2026-12-17. Config and static assets only: no schema change, **no migration**.
**Source of truth:** [`docs/brand/MHG-Console-Brand-Guidelines.pdf`](brand/MHG-Console-Brand-Guidelines.pdf)
(Edition 1, December 2026, 15 pages). Where this doc and the guide disagree, the guide wins.

The Console has its own colour, Navy on Sky (PR 14), and keeps the MHG monogram
as its mark. It shares Inter, Work Sans, spacing, radii and the 240px rail with
Inspire and InspiredREV, but **never their colours**. Inspire's equivalent is
mhotels-inspire `docs/32-brand-identity.md`; InspiredREV's is
mhg-inspiredrev `docs/03-brand-identity.md`.

## What changed

| Area | Before | Now |
| --- | --- | --- |
| Mark | Two raster PNGs lifted from a flattened image (`mhg-monogram-reverse.png`, `mhg-wordmark.png`): wobbly edges, a navy notch baked into the M, the G's top clipped | Clean SVGs in `public/brand/mhg/`, redrawn (see "The artwork") |
| Nav header | Reversed PNG, 30px (28px on phones) | `mhg-monogram-reversed.svg`, same 30px / 28px from PR 13 |
| Login | Wordmark PNG, 64px | `mhg-lockup-stacked.svg`, same 64px |
| Favicon / app icon | None | `src/app/icon.svg` + `favicon.ico` (the small-size mark, below) and `src/app/apple-icon.png` (full monogram, 180px, 22% corners). Next serves all three from the file convention. |
| Old PNGs | `public/brand/` | Archived in `docs/brand/archive/2026-12-raster/` |
| Tokens | Unchanged | Comments only: nav navy is MHG Navy; gold lives only in the mark |

## The artwork

The 800px wordmark PNG was traced at 8×, then rebuilt rather than kept as a trace:

- **Cap height is 100u.** The monogram is 296.3u wide; the G overshoots by 1.7u above and 1.8u below.
- **The arc is two circles.** Upper edge radius 186.6u, lower edge 220.4u, meeting at
  tips A (21.3, 91.7) and B (261.5, 87.8). Fitted to the original to about 1px on average at 800px wide.
- **One channel.** Every letter clears the arc by 2.1u (the original's gaps varied from 1 to 4).
  The arc's left tip still lands on the M's first stem, as drawn.
- **M and H stems are true lines,** and all ten of their serifs use one bracket curve, scaled per
  stem. The G is a smoothed trace with its beak and stem edges made truly vertical.
- **MAZ HOTELS GROUP** in the stacked lockup is now Work Sans Regular, outlined, tracked to
  the monogram's exact width, cap height 17u, 22u below the baseline. The old raster used an
  unknown geometric sans; Work Sans keeps it inside the shared type system.

### Files (`public/brand/mhg/`)

| File | Use |
| --- | --- |
| `mhg-monogram.svg` | Primary: navy `#0B2545` letters, arc `#AF8C4D`. White and Sky grounds. |
| `mhg-monogram-reversed.svg` | White letters, arc `#D2A95E`. Navy grounds; the nav rail. |
| `mhg-monogram-mono-navy.svg`, `-mono-white.svg`, `-mono-black.svg` | One-colour uses. |
| `mhg-lockup-stacked.svg` (+ `-reversed`, `-mono-*`) | Monogram over MAZ HOTELS GROUP. Login. |
| `mhg-app-icon.svg`, `app-icon-512.png`, `app-icon-1024.png` | Navy tile, 22% corners, mark 72% of the width. |
| `mhg-favicon.svg`, `favicon-16/32/48.png` | Small-size mark (Maz, 2026-12-17): the monogram's serif M alone, thickened, with a heavy gold arc and a wide channel, on a navy tile with 18% corners. The full MHG was unreadable at tab size. |
| `apple-touch-icon-180.png` | Home-screen icon. |

## Rules (guide pages 4 to 8)

- **Clear space** is half the cap height (50u) on every side.
- **Minimum size:** monogram 24px tall (8mm print); stacked lockup 64px tall (22mm). Below
  24px, use the small-size mark (serif M + arc): the channel round the arc fills in.
- **Gold is only the arc.** `gold-500` on navy (7.0:1), `gold-600` on white (3.1:1). Never text,
  never letters, never a status. Gold text, if ever needed, is `gold-800`.
- **Three lockups only:** monogram, stacked lockup, nav header (reversed monogram 30px with
  "Corporate Console" in Inter 12px `nav-dim`, 8px below).
- Don't stretch, rotate, recolour, swap letter and arc colours, add effects, move the arc,
  put the navy mark on a mid-tone, or invent lockups.

## Colour (guide pages 9 and 10)

| Name | Hex | Tailwind |
| --- | --- | --- |
| MHG Navy | `#0B2545` | `nav`, `brand-900` |
| Sky | `#EEF5FC` | `slate-50` (page) |
| White | `#FFFFFF` | cards |
| Console Blue | `#1C4F96` | `brand-600` (primary button, links) |
| Deep Blue | `#143C75` | `brand-700` (hover) |
| Focus Blue | `#2F6FBD` | `brand-500` (focus ring) |
| Baby Blue | `#8EC5F2` | `nav-marker` |
| Arc Gold | `#D2A95E` / `#AF8C4D` | `gold-500` / `gold-600` |
| Ink / Muted / Rule | `#142235` / `#4A5C74` / `#CDDBEA` | `slate-900` / `slate-600` / `slate-200` |

Status colours (`success`, `warning`, `danger`, `status-*`) are unchanged and never carry brand.

**One shared colour.** `#D2A95E` is MHG's gold, and Inspire's Key Gold is the same hex. It is
the parent company's colour, so the Console keeps it, but only inside the mark.

## Not done yet

- Dark theme for the Console.
- Pantone and CMYK values for print. The guide gives screen values only.
- The lookbook is also on claude.ai (owner-only until shared):
  https://claude.ai/artifact/UgYTc753v3iDyokoZy7ctZ
