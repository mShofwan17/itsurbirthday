import type { CSSProperties } from "react";
import type { Metadata, Viewport } from "next";
import { Baloo_2, Handlee, Nunito, Press_Start_2P } from "next/font/google";

import { birthdayConfig, birthdayTheme } from "@/config/birthday";

import "./globals.css";

const nunito = Nunito({
  subsets: ["latin"],
  variable: "--font-nunito",
  display: "swap",
});

const baloo2 = Baloo_2({
  subsets: ["latin"],
  variable: "--font-baloo-2",
  display: "swap",
});

const pressStart2P = Press_Start_2P({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-press-start-2p",
  display: "swap",
});

/** Handwriting for the final birthday letter on its lined paper. */
const handlee = Handlee({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-handlee",
  display: "swap",
});

/**
 * Mirrors the palette from `src/config/birthday.ts` into the custom properties
 * behind the `bd-*` Tailwind tokens (see `globals.css`). Editing the colours
 * there is enough — nothing else needs touching.
 */
const themeStyle = {
  "--bd-soft-pink": birthdayTheme.softPink,
  "--bd-peach": birthdayTheme.peach,
  "--bd-coral": birthdayTheme.coral,
  "--bd-warm-orange": birthdayTheme.warmOrange,
  "--bd-cream": birthdayTheme.cream,
  "--bd-deep-rose": birthdayTheme.deepRose,
  "--bd-deep-orange": birthdayTheme.deepOrange,
  "--bd-warm-brown": birthdayTheme.warmBrown,
} as CSSProperties;

export const metadata: Metadata = {
  title: birthdayConfig.welcomeTitle,
  description: birthdayConfig.welcomeMessage,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: birthdayTheme.peach,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${nunito.variable} ${baloo2.variable} ${pressStart2P.variable} ${handlee.variable}`}
    >
      <body style={themeStyle} className="font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
