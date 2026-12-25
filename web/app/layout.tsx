import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });

export const metadata: Metadata = {
  metadataBase: new URL("https://www.buffetfindr.com"),
  title: "BuffetFindr — Find Verified Indian Buffets Across US, Canada, UK & Singapore",
  description:
    "Map and compare 2,500+ verified Indian and South Asian buffet restaurants across 68 metro areas in the US, Canada, UK & Singapore. Filter by Daily, Weekend-Only, and Weekday lunch buffets with hours, ratings, and directions.",
  keywords: [
    "indian buffet",
    "indian buffet near me",
    "indian lunch buffet",
    "sunday indian buffet",
    "weekend indian buffet",
    "indian restaurant buffet",
    "south asian buffet",
    "toronto indian buffet",
    "brampton indian buffet",
    "london indian buffet",
    "birmingham indian buffet",
    "manchester indian buffet",
    "singapore indian buffet",
  ],
  icons: {
    icon: "/favicon.png",
    apple: "/icon.png",
  },
  openGraph: {
    title: "BuffetFindr — Find Verified Indian Buffets Across US, Canada, UK & Singapore",
    description:
      "Map and compare 2,500+ Indian & South Asian buffet restaurants across 68 metro areas in the US, Canada, UK & Singapore, tagged by Daily vs. Weekend-Only schedules.",
    url: "https://www.buffetfindr.com",
    siteName: "BuffetFindr",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "BuffetFindr — Find Verified Indian Buffets Across US, Canada, UK & Singapore",
    description:
      "2,500+ Indian & South Asian buffet restaurants across 68 US, Canada, UK & Singapore metros — with verified scores, Daily vs. Weekend schedules, hours, and maps.",
  },
  // "./" is each page's own path. A fixed URL here is inherited by every page that doesn't
  // set one, which told search engines the blog and privacy pages were copies of the home page.
  alternates: { canonical: "./" },
};

export const viewport: Viewport = {
  themeColor: "#C94A1F",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={geist.variable}>
      <body>{children}<SiteAnalytics /></body>
    </html>
  );
}
