import type { Metadata } from "next";
import localFont from "next/font/local";
import Motion from "@/components/Motion";
import "./globals.css";
import "./dandelion.css";

const serif = localFont({
  src: "../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2",
  variable: "--display",
  weight: "400",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});
const sans = localFont({
  src: "../../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2",
  variable: "--sans",
  weight: "100 900",
  display: "swap",
});

const description = "Computer science student at MacEwan University and founder of WeedOutYEG in Edmonton.";
export const metadata: Metadata = {
  metadataBase: new URL(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || "madhav-portfolio-26ud.vercel.app"}`),
  title: "Madhav Kaushik",
  description,
  openGraph: {title: "Madhav Kaushik", description, type:"website", locale: "en_CA"},
  twitter: {card:"summary_large_image"},
};

export default function RootLayout({children}: { children: React.ReactNode }) {
  return <html lang="en" className={`${serif.variable} ${sans.variable}`}>
    <body>
      <a className="skip" href="#about">Skip to content</a>
      <Motion />
      {children}
    </body>
  </html>;
}
