import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Hanken_Grotesk } from "next/font/google";
import type { ReactNode } from "react";

import "./globals.css";

// Türkçe karakterler için latin-ext şart; yoksa ş/ğ/ı yedek fonttan gelir.
const hanken = Hanken_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-hanken", display: "swap" });
const bricolage = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"], variable: "--font-bricolage", display: "swap" });

export const metadata: Metadata = {
  title: { default: "AEGIS", template: "%s · AEGIS" },
  description: "Kurum doğrulama, yaptırım ve PEP taraması, denetime dayanıklı dosya.",
};

export const viewport: Viewport = { themeColor: "#efeeec", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr" className={`${hanken.variable} ${bricolage.variable}`}>
      <body>{children}</body>
    </html>
  );
}
