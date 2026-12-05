// Dependency-free grid clustering for web map markers.
//
// Rendering 1,800+ SVG markers at once slows down Google Maps, so we filter to
// the visible viewport (with padding) and bucket nearby restaurants onto a
// power-of-two Web Mercator coordinate grid anchored to absolute lat/lng.
// Because cell boundaries never depend on viewport center, clusters stay
// stable while panning.

import type { MapBounds, RestaurantSummary } from "./types";

export interface MapPinItem {
  type: "pin";
  key: string;
  restaurant: RestaurantSummary;
}

export interface MapClusterGroup {
  type: "cluster";
  key: string;
  lat: number;
  lng: number;
  count: number;
  hasHigh: boolean;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export type MapClusterItem = MapPinItem | MapClusterGroup;

/** At or above this Google Maps zoom level, every visible restaurant renders as its own pin. */
const NO_CLUSTER_ZOOM = 13;
/** Target grid cell width/height in screen pixels (power-of-two fraction of 256px tiles: 256 / 64 = 4). */
const CELLS_PER_TILE = 4;
/** Hard cap on individual pins when clustering is disabled (selected pin is always included). */
const MAX_PINS = 250;
/** Viewport padding fraction on each side so edge pins don't pop in while panning. */
const BOUNDS_PADDING = 0.25;
/** Maximum Web Mercator latitude to keep projection finite. */
const MAX_MERCATOR_LAT = 85.05112878;

function isValidCoord(lat: number | null | undefined, lng: number | null | undefined): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    !(lat === 0 && lng === 0)
  );
}

/** Project lat/lng into normalized Web Mercator [0, 1) coordinates. */
function projectMercator(lat: number, lng: number): [number, number] {
  const clampedLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const x = (lng + 180) / 360;
  const y = 0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI);
  return [x, y];
}

/**
 * Great-circle Haversine distance between two lat/lng points in miles.
 */
export function distanceMiles(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Cluster restaurants for the web map based on the current viewport bounds and zoom level.
 *
 * - Filters to `bounds` expanded by 25% on every side (if `bounds` is provided).
 * - When `zoom >= 13`, returns individual pins (up to 250).
 * - Otherwise groups pins onto an absolute power-of-two coordinate grid so clusters
 *   do not reshuffle while panning.
 * - If `selectedId` matches a restaurant in `list`, it is always returned as an
 *   individual pin (never buried inside a cluster).
 */
export function clusterWebRestaurants(
  list: RestaurantSummary[],
  bounds: MapBounds | null,
  zoom: number,
  selectedId?: string | null,
): MapClusterItem[] {
  let south = -90;
  let north = 90;
  let west = -180;
  let east = 180;

  if (bounds) {
    const latSpan = Math.max(0, bounds.north - bounds.south);
    const wraps = bounds.east <= bounds.west;
    const lngSpan = wraps ? 360 : Math.max(0, bounds.east - bounds.west);
    const padLat = latSpan * BOUNDS_PADDING;
    const padLng = lngSpan * BOUNDS_PADDING;

    south = Math.max(-90, bounds.south - padLat);
    north = Math.min(90, bounds.north + padLat);
    west = wraps ? -180 : Math.max(-180, bounds.west - padLng);
    east = wraps ? 180 : Math.min(180, bounds.east + padLng);
  }

  let selectedRestaurant: RestaurantSummary | null = null;
  const visible: RestaurantSummary[] = [];

  for (const r of list) {
    if (!isValidCoord(r.lat, r.lng)) continue;
    if (selectedId && r.place_id === selectedId) {
      selectedRestaurant = r;
      continue;
    }
    if (r.lat < south || r.lat > north || r.lng < west || r.lng > east) continue;
    visible.push(r);
  }

  if (zoom >= NO_CLUSTER_ZOOM) {
    const cap = selectedRestaurant ? MAX_PINS - 1 : MAX_PINS;
    const items: MapClusterItem[] = visible.slice(0, cap).map(r => ({
      type: "pin",
      key: r.place_id,
      restaurant: r,
    }));
    if (selectedRestaurant) {
      items.push({
        type: "pin",
        key: selectedRestaurant.place_id,
        restaurant: selectedRestaurant,
      });
    }
    return items;
  }

  // Power-of-two grid anchored to absolute Mercator coordinates (4 cells per 256px tile = 64px cells).
  const z = Math.max(0, Math.min(20, Math.round(zoom)));
  const gridSize = CELLS_PER_TILE * Math.pow(2, z);

  const cells = new Map<string, RestaurantSummary[]>();
  for (const r of visible) {
    const [mx, my] = projectMercator(r.lat, r.lng);
    const cx = Math.floor(mx * gridSize);
    const cy = Math.floor(my * gridSize);
    const cellKey = `${z}:${cx}:${cy}`;
    const bucket = cells.get(cellKey);
    if (bucket) bucket.push(r);
    else cells.set(cellKey, [r]);
  }

  const items: MapClusterItem[] = [];
  for (const [cellKey, bucket] of cells) {
    if (bucket.length === 1) {
      items.push({ type: "pin", key: bucket[0].place_id, restaurant: bucket[0] });
      continue;
    }

    let sumLat = 0;
    let sumLng = 0;
    let hasHigh = false;
    let minLat = 90;
    let maxLat = -90;
    let minLng = 180;
    let maxLng = -180;

    for (const r of bucket) {
      sumLat += r.lat;
      sumLng += r.lng;
      if (r.buffet_score >= 60) hasHigh = true;
      if (r.lat < minLat) minLat = r.lat;
      if (r.lat > maxLat) maxLat = r.lat;
      if (r.lng < minLng) minLng = r.lng;
      if (r.lng > maxLng) maxLng = r.lng;
    }

    items.push({
      type: "cluster",
      // Include count and high-confidence flag so marker icons refresh when filters change.
      key: `c:${cellKey}:${bucket.length}:${hasHigh ? 1 : 0}`,
      lat: sumLat / bucket.length,
      lng: sumLng / bucket.length,
      count: bucket.length,
      hasHigh,
      minLat,
      maxLat,
      minLng,
      maxLng,
    });
  }

  if (selectedRestaurant) {
    items.push({
      type: "pin",
      key: selectedRestaurant.place_id,
      restaurant: selectedRestaurant,
    });
  }

  return items;
}
