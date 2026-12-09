import type { Metadata } from 'next';

import { Inter, Work_Sans } from "next/font/google";
import './globals.css';

/* Same two families as Inspire (its brand guide §10): Inter for the product,
   Work Sans for brand moments like the login headline. */
const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-inter", display: "swap" });
const workSans = Work_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-work-sans", display: "swap" });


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
