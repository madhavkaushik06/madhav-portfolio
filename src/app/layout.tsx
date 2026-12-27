import type { Metadata } from "next";
import localFont from "next/font/local";
import Motion from "@/components/Motion";
import { profile } from "./profile";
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

const title = "Madhav Kaushik | Business Operations & Computer Science";
const { description } = profile;
export const metadata: Metadata = {
  metadataBase: new URL(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || "madhav-portfolio-26ud.vercel.app"}`),
  title,
  description,
  openGraph: {title, description, type:"profile", firstName:"Madhav", lastName:"Kaushik", locale: "en_CA"},
  twitter: {card:"summary_large_image", title, description},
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
