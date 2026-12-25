import { BadgeCheck } from "lucide-react";
import { formatDays } from "@/lib/buffet-days";
import type { RestaurantWithDetails } from "@/lib/types";

type Buffet = Pick<RestaurantWithDetails, "buffet_days" | "buffet_hours" | "buffet_schedule" | "owner_confirmed_at">;

/** The exact days for the photo badge ("Fri–Sun"), once the restaurant has confirmed them. */
export function confirmedDays(r: Buffet): string | null {
  return r.owner_confirmed_at && r.buffet_days?.length ? formatDays(r.buffet_days) : null;
}

/** "Buffet: Fri–Sun, 11:30 AM – 3 PM", shown only when the restaurant itself confirmed it. */
export function ConfirmedBuffet({ restaurant: r }: { restaurant: Buffet }) {
  if (!r.owner_confirmed_at) return null;
  const facts =
    r.buffet_schedule === "DISCONTINUED"
      ? "no longer offered"
      : [confirmedDays(r), r.buffet_hours].filter(Boolean).join(", ");
  if (!facts) return null;
  // A fixed time zone, so the server and the browser print the same date.
  const date = new Date(r.owner_confirmed_at).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York",
  });
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-green-200 bg-green-50 p-4">
      <BadgeCheck size={18} className="mt-0.5 flex-shrink-0 text-green-700" aria-hidden="true" />
      <div className="min-w-0">
        <p className="break-words text-sm font-semibold text-[var(--text)]">Buffet: {facts}</p>
        <p className="mt-0.5 text-xs text-green-800">Confirmed by the restaurant · {date}</p>
      </div>
    </div>
  );
}
