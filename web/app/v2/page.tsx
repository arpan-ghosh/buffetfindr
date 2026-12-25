import type { Metadata } from "next";
import thumbs from "@/data/thumbs.json";
import { Finder } from "@/components/v2/Finder";
import type { Tray } from "@/components/v2/FrontDoor";
import { getMetros, roundedTotal } from "@/components/v2/data";
import { ALL_REGION_FILES } from "@/lib/regions";
import { snapshotBuffets } from "@/lib/snapshot";
import { cityFromAddress } from "@/lib/utils";

export const metadata: Metadata = {
  title: "BuffetFindr: is the Indian buffet on today?",
  description: "Indian and South Asian buffets near you, the days they run, and who’s open now.",
  alternates: { canonical: "https://www.buffetfindr.com" },
};

/** One for each day, chosen by eye: real buffet lines at listed restaurants. */
const TRAYS = [
  "ChIJIUfEkmeLNIgRelZ46siYves", // Taj Mahal, Pittsburgh
  "ChIJRZNQRlNnXIYRgTmWGEUN55k", // India Palace, San Antonio
  "ChIJgROY0HHxeUgRuV1n-HTy7CQ", // Slice of India, Derby
  "ChIJowJBbQjZhVQRPqpcuYbKHFk", // Tandoori Flame, Delta
  "ChIJs4PwTMqJa4cRmFHfIq-aK78", // Yak & Yeti, Westminster
  "ChIJvUKtenE-K4gR3Lm9Q24Yom0", // Tandoori Flame, Brampton
  "ChIJEyJPrIpAK4gRh3fpz_zWiz4", // Tandoori Flame, Mississauga
];

export default function V2Home() {
  const saved = thumbs as Record<string, { src: string }>;
  const byId = new Map(snapshotBuffets(ALL_REGION_FILES).map(r => [r.place_id, r]));
  const trays: Tray[] = TRAYS.flatMap(id => {
    const r = byId.get(id);
    return r && saved[id] ? [{ id, name: r.name, place: cityFromAddress(r.address), src: saved[id].src }] : [];
  });
  const metros = getMetros();
  return (
    <>
      {/* Before the first paint: don't flash the front door when the address asks for a list. */}
      <script dangerouslySetInnerHTML={{ __html: `if(/[?&](region|near|find|place)=/.test(location.search))document.currentScript.parentElement.setAttribute("data-v2-finder","")` }} />
      <Finder metros={metros} trays={trays} total={roundedTotal(metros)} />
    </>
  );
}
