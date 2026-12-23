import { revalidatePath } from "next/cache";
import { invalidateByTag } from "@vercel/functions";
import { RESTAURANTS_TAG, SPONSORED_TAG } from "./cache";

/** Without this API on Vercel, invalidateByTag quietly does nothing. */
function hasPurgeApi(): boolean {
  const ctx = (globalThis as Record<symbol, { get?: () => { purge?: unknown } | undefined } | undefined>)[
    Symbol.for("@vercel/request-context")
  ];
  return Boolean(ctx?.get?.()?.purge);
}

async function purgeTag(tag: string) {
  if (process.env.VERCEL && !hasPurgeApi()) throw new Error("Vercel purge API unavailable");
  await invalidateByTag(tag);
}

/** After a sponsored spot starts or ends. False if visitors may see the old answer for a day. */
export async function purgeSponsored(): Promise<boolean> {
  try {
    await purgeTag(SPONSORED_TAG);
    return true;
  } catch (err) {
    console.warn("[admin] spot saved, but the cache was not purged:", err instanceof Error ? err.message : err);
    return false;
  }
}

/**
 * Lists and pages are cached for 30 days, so a change to a restaurant refreshes them now.
 * Returns false if any part failed: the change is saved, but visitors may see the old
 * version until the next deployment.
 */
export async function purgeRestaurant(placeId: string): Promise<boolean> {
  try {
    revalidatePath(`/restaurant/${placeId}`);
    revalidatePath("/buffets", "layout");
    revalidatePath(`/v2/restaurant/${placeId}`);
    revalidatePath("/v2/buffets", "layout");
    await purgeTag(RESTAURANTS_TAG);
    return true;
  } catch (err) {
    console.warn("[admin] saved, but the cache was not purged:", err instanceof Error ? err.message : err);
    return false;
  }
}
