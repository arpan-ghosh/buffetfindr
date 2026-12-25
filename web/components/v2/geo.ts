import type { MapBounds } from "@/lib/types";

export interface LatLng { lat: number; lng: number }

/** The area most of the rows are in, ignoring the few farthest out. */
export function boundsOf(points: LatLng[]): MapBounds | null {
  if (!points.length) return null;
  const cut = (v: number[]) => {
    v.sort((a, b) => a - b);
    const skip = v.length > 20 ? Math.floor(v.length * 0.06) : 0;
    return [v[skip], v[v.length - 1 - skip]];
  };
  const [south, north] = cut(points.map(p => p.lat));
  const [west, east] = cut(points.map(p => p.lng));
  const pad = 0.02;
  return { south: south - pad, north: north + pad, west: west - pad, east: east + pad };
}
