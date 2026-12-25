import type { Metadata, Viewport } from "next";
import { Anek_Latin } from "next/font/google";
import { AskDock } from "@/components/v2/AskDock";
import "./v2.css";

// One family for everything: wide for signs, narrow for timetables. Drawn by Ek Type in Mumbai.
const anek = Anek_Latin({ subsets: ["latin"], axes: ["wdth"], variable: "--font-anek", display: "swap" });

export const metadata: Metadata = { robots: { index: false, follow: true } }; // a beta of pages that are already indexed
export const viewport: Viewport = { themeColor: "#E3E9E5", width: "device-width", initialScale: 1, maximumScale: 5 };

export default function V2Layout({ children }: { children: React.ReactNode }) {
  // The home page marks this element before React starts.
  return <div suppressHydrationWarning className={`bf ${anek.variable}`}>{children}<AskDock /></div>;
}
