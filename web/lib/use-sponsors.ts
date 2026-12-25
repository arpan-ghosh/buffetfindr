import { useEffect, useState } from "react";
import { runningSponsors, type Sponsor } from "@/lib/sponsored";

/** Loaded separately from the lists, because those are cached for 30 days. */
export function useSponsors(): Sponsor[] {
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/sponsored")
      .then(res => (res.ok ? res.json() : null))
      .then(data => { if (!cancelled && Array.isArray(data?.sponsored)) setSponsors(runningSponsors(data.sponsored)); })
      .catch(() => {}); // the list works without them
    return () => { cancelled = true; };
  }, []);
  return sponsors;
}
