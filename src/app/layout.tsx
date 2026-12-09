import type { Metadata } from 'next';

import localFont from 'next/font/local';
import './globals.css';

/* Same two families as Inspire (its brand guide §10): Inter for the product,
   Work Sans for brand moments like the login headline. Self-hosted from
   ./fonts (Fontsource builds, SIL OFL) so the build never fetches Google
   Fonts: a bad response from Google failed the production build on 2026-12-09. */
const inter = localFont({
  src: [
    { path: './fonts/inter-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/inter-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './fonts/inter-latin-600-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-inter',
  display: 'swap',
});
const workSans = localFont({
  src: [
    { path: './fonts/work-sans-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/work-sans-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './fonts/work-sans-latin-600-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-work-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'MHG Corporate Console',
  description: 'The registry plane — properties, groups, people and the Inn Code Standard.',
};

/** Chrome lives in the (console) group, so /login renders without it. */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${workSans.variable}`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
