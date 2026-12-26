import type { Metadata } from "next";

// The previous design, kept for anyone who prefers it. Search engines should list only the current pages.
export const metadata: Metadata = {
  robots: { index: false, follow: true },
  alternates: { canonical: "https://www.buffetfindr.com" },
};

export default function OldLayout({ children }: { children: React.ReactNode }) {
  return children;
}
