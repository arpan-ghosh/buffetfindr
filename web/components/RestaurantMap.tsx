"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GoogleMap, useJsApiLoader, Marker } from "@react-google-maps/api";
import type { MapBounds, RestaurantSummary } from "@/lib/types";
import { clusterWebRestaurants, type MapClusterGroup } from "@/lib/cluster";

const REGION_VIEW: Record<string, { center: { lat: number; lng: number }; zoom: number }> = {
  all:     { center: { lat: 42.5,  lng: -96.0  }, zoom: 4  },
  dmv:     { center: { lat: 38.95, lng: -77.1  }, zoom: 10 },
  boston:  { center: { lat: 42.36, lng: -71.06 }, zoom: 11 },
  nyc:     { center: { lat: 40.73, lng: -73.95 }, zoom: 11 },
  philly:  { center: { lat: 39.95, lng: -75.25 }, zoom: 11 },
  nj:      { center: { lat: 40.45, lng: -74.35 }, zoom: 10 },
  chicago: { center: { lat: 41.95, lng: -87.78 }, zoom: 10 },
  seattle: { center: { lat: 47.62, lng: -122.20 }, zoom: 10 },
  la:      { center: { lat: 33.95, lng: -118.10 }, zoom: 9  },
  dallas:  { center: { lat: 32.92, lng: -96.85  }, zoom: 10 },
  houston: { center: { lat: 29.72, lng: -95.50  }, zoom: 10 },
  miami:   { center: { lat: 25.85, lng: -80.25  }, zoom: 10 },
  atlanta: { center: { lat: 33.90, lng: -84.30  }, zoom: 10 },
  bayarea: { center: { lat: 37.50, lng: -122.05 }, zoom: 9  },
  phoenix: { center: { lat: 33.45, lng: -111.99 }, zoom: 10 },
  columbus:   { center: { lat: 40.02, lng: -83.01 }, zoom: 10 },
  cincinnati: { center: { lat: 39.25, lng: -84.45 }, zoom: 10 },
  cleveland:  { center: { lat: 41.48, lng: -81.70 }, zoom: 10 },
  austin:      { center: { lat: 30.38, lng: -97.74  }, zoom: 10 },
  sanantonio:  { center: { lat: 29.52, lng: -98.52  }, zoom: 10 },
  sandiego:    { center: { lat: 32.92, lng: -117.15 }, zoom: 10 },
  sacramento:  { center: { lat: 38.60, lng: -121.40 }, zoom: 10 },
  lasvegas:    { center: { lat: 36.13, lng: -115.17 }, zoom: 10 },
  detroit:     { center: { lat: 42.47, lng: -83.25  }, zoom: 10 },
  minneapolis: { center: { lat: 44.94, lng: -93.27  }, zoom: 10 },
  denver:      { center: { lat: 39.71, lng: -104.96 }, zoom: 10 },
  tampa:       { center: { lat: 27.98, lng: -82.50  }, zoom: 10 },
  orlando:     { center: { lat: 28.52, lng: -81.40  }, zoom: 10 },
  charlotte:   { center: { lat: 35.22, lng: -80.80  }, zoom: 10 },
  raleigh:     { center: { lat: 35.84, lng: -78.82  }, zoom: 10 },
  indianapolis:{ center: { lat: 39.83, lng: -86.16  }, zoom: 10 },
  pittsburgh:  { center: { lat: 40.44, lng: -80.00  }, zoom: 10 },
  portland:    { center: { lat: 45.52, lng: -122.68 }, zoom: 10 },
  stlouis:     { center: { lat: 38.64, lng: -90.35  }, zoom: 10 },
  kansascity:  { center: { lat: 39.02, lng: -94.64  }, zoom: 10 },
  nashville:   { center: { lat: 36.12, lng: -86.78  }, zoom: 10 },
  saltlakecity:{ center: { lat: 40.66, lng: -111.89 }, zoom: 10 },
  ct:          { center: { lat: 41.52, lng: -72.85  }, zoom: 9  },
  nh:          { center: { lat: 43.15, lng: -71.50  }, zoom: 8  },
  milwaukee:   { center: { lat: 43.04, lng: -88.00  }, zoom: 10 },
  jacksonville:{ center: { lat: 30.26, lng: -81.60  }, zoom: 10 },
  centralvalley:{ center: { lat: 36.75, lng: -119.78 }, zoom: 8  },
  upstateny:   { center: { lat: 42.90, lng: -76.50  }, zoom: 7  },
  neworleans:  { center: { lat: 30.05, lng: -90.35  }, zoom: 9  },
  oklahomacity:{ center: { lat: 35.47, lng: -97.52  }, zoom: 10 },
  louisville:  { center: { lat: 38.20, lng: -85.62  }, zoom: 9  },
  memphis:     { center: { lat: 35.13, lng: -89.86  }, zoom: 10 },
  omaha:       { center: { lat: 41.20, lng: -96.15  }, zoom: 9  },
  tucson:      { center: { lat: 32.25, lng: -110.94 }, zoom: 10 },
  albuquerque: { center: { lat: 35.25, lng: -106.45 }, zoom: 9  },
  birmingham:  { center: { lat: 33.75, lng: -86.78  }, zoom: 8  },
  toronto:     { center: { lat: 43.68, lng: -79.55  }, zoom: 10 },
  vancouver:   { center: { lat: 49.18, lng: -122.90 }, zoom: 10 },
  calgary:     { center: { lat: 51.06, lng: -114.05 }, zoom: 10 },
  edmonton:    { center: { lat: 53.52, lng: -113.50 }, zoom: 10 },
  ottawa:      { center: { lat: 45.38, lng: -75.70  }, zoom: 10 },
  montreal:    { center: { lat: 45.51, lng: -73.62  }, zoom: 10 },
  winnipeg:    { center: { lat: 49.88, lng: -97.15  }, zoom: 10 },
  london:       { center: { lat: 51.51, lng: -0.15  }, zoom: 10 },
  birminghamuk: { center: { lat: 52.50, lng: -1.89  }, zoom: 10 },
  manchester:   { center: { lat: 53.50, lng: -2.25  }, zoom: 10 },
  leeds:        { center: { lat: 53.72, lng: -1.55  }, zoom: 9  },
  leicester:    { center: { lat: 52.68, lng: -1.15  }, zoom: 9  },
  glasgow:      { center: { lat: 55.86, lng: -4.25  }, zoom: 10 },
  edinburgh:    { center: { lat: 55.95, lng: -3.19  }, zoom: 10 },
  liverpool:    { center: { lat: 53.41, lng: -2.96  }, zoom: 10 },
  bristol:      { center: { lat: 51.48, lng: -2.65  }, zoom: 9  },
  newcastle:    { center: { lat: 54.90, lng: -1.50  }, zoom: 10 },
  singapore:    { center: { lat: 1.35,  lng: 103.82 }, zoom: 11 },
};

const MAP_STYLE = [
  { featureType: "poi",        stylers: [{ visibility: "off" }] },
  { featureType: "poi.park",   stylers: [{ visibility: "simplified" }] },
  { featureType: "transit",    stylers: [{ visibility: "off" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "road.arterial", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "road.highway",  elementType: "labels", stylers: [{ visibility: "simplified" }] },
  { featureType: "water",     elementType: "geometry", stylers: [{ color: "#d4e6f1" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#f5f5f0" }] },
];

const MAP_CONTAINER_STYLE = { width: "100%", height: "100%" };

const MAP_OPTIONS: google.maps.MapOptions = {
  styles: MAP_STYLE,
  disableDefaultUI: true,
  zoomControl: true,
  gestureHandling: "greedy",
  clickableIcons: false,
};

export interface UserLocation {
  lat: number;
  lng: number;
}

export interface MapFocusTarget {
  lat: number;
  lng: number;
  zoom?: number;
  seq: number;
}

interface Props {
  restaurants: RestaurantSummary[];
  selected?: string | null;
  region: string;
  onSelect: (placeId: string) => void;
  /** Visible area, reported each time the map comes to rest (never while it is moving). */
  onBoundsChange?: (bounds: MapBounds) => void;
  /** The map could not load, so no bounds will ever be reported. */
  onUnavailable?: () => void;
  /** User's current location ("Near Me"), rendered as a blue dot with halo ring. */
  userLocation?: UserLocation | null;
  /** Imperatively pan & zoom the map whenever `seq` changes. */
  focusTarget?: MapFocusTarget | null;
}

function markerIcon(selected: boolean, score: number) {
  const high  = score >= 60;
  const color = selected ? "#1c1c1e" : high ? "#f97316" : "#fb923c";
  const size  = selected ? 42 : 34;
  const r     = size / 2 - 2;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="${color}" stroke="white" stroke-width="2.5"/>
    <text x="${size / 2}" y="${size / 2 + 5}" text-anchor="middle" font-size="14" font-family="system-ui,sans-serif">🍛</text>
  </svg>`;

  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new window.google.maps.Size(size, size),
    anchor:     new window.google.maps.Point(size / 2, size / 2),
  };
}

function clusterIcon(count: number, hasHigh: boolean) {
  const color = hasHigh ? "#C94A1F" : "#D4891A";
  const label = String(count);
  const isPill = count >= 100;
  const w = count >= 1000 ? 60 : isPill ? 54 : count >= 10 ? 42 : 38;
  const h = isPill ? 40 : w;
  const fontSize = count >= 1000 ? 12 : 13;

  const shape = isPill
    ? `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="${(h - 4) / 2}" ry="${(h - 4) / 2}" fill="${color}" stroke="white" stroke-width="3"/>`
    : `<circle cx="${w / 2}" cy="${h / 2}" r="${h / 2 - 2}" fill="${color}" stroke="white" stroke-width="3"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    ${shape}
    <text x="${w / 2}" y="${h / 2}" dy="0.35em" text-anchor="middle" fill="white" font-size="${fontSize}" font-weight="700" font-family="system-ui,-apple-system,sans-serif">${label}</text>
  </svg>`;

  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new window.google.maps.Size(w, h),
    anchor:     new window.google.maps.Point(w / 2, h / 2),
  };
}

function userLocationIcon() {
  const size = 40;
  const c = size / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <circle cx="${c}" cy="${c}" r="18" fill="#4285F4" fill-opacity="0.18" stroke="#4285F4" stroke-opacity="0.32" stroke-width="1"/>
    <circle cx="${c}" cy="${c}" r="7.5" fill="#4285F4" stroke="white" stroke-width="2.5"/>
  </svg>`;

  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new window.google.maps.Size(size, size),
    anchor:     new window.google.maps.Point(c, c),
  };
}

export function RestaurantMap({
  restaurants,
  selected,
  region,
  onSelect,
  onBoundsChange,
  onUnavailable,
  userLocation,
  focusTarget,
}: Props) {
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "",
  });

  const mapRef = useRef<google.maps.Map | null>(null);
  const regionRef = useRef(region);
  regionRef.current = region;
  const loadedRegionRef = useRef<string | null>(null);
  const focusTargetRef = useRef(focusTarget);
  focusTargetRef.current = focusTarget;
  const lastFocusSeqRef = useRef<number | null>(null);

  // Keep initialView aligned with `region` until the map actually mounts, then hold steady
  // so internal re-renders from onIdle don't snap the camera back.
  const initialViewRef = useRef<{ center: { lat: number; lng: number }; zoom: number } | null>(null);
  if (!mapRef.current) {
    initialViewRef.current = REGION_VIEW[region] ?? REGION_VIEW.dmv;
  }
  const initialView = initialViewRef.current ?? REGION_VIEW[region] ?? REGION_VIEW.dmv;

  const [currentBounds, setCurrentBounds] = useState<MapBounds | null>(null);
  const [currentZoom, setCurrentZoom] = useState<number>(initialView.zoom);

  const onLoad = useCallback((map: google.maps.Map) => {
    mapRef.current = map;
    loadedRegionRef.current = regionRef.current;

    const ft = focusTargetRef.current;
    if (ft && lastFocusSeqRef.current !== ft.seq) {
      lastFocusSeqRef.current = ft.seq;
      map.panTo({ lat: ft.lat, lng: ft.lng });
      map.setZoom(ft.zoom ?? 11);
    }
  }, []);

  const onIdle = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;

    const z = map.getZoom();
    if (typeof z === "number") {
      setCurrentZoom(z);
    }

    const b = map.getBounds()?.toJSON();
    if (!b) return;
    // Zoomed out far enough to wrap around the globe: treat it as every longitude.
    const wraps = b.east <= b.west;
    const nextBounds: MapBounds = {
      south: Math.max(b.south, -90),
      north: Math.min(b.north, 90),
      west:  wraps ? -180 : Math.max(b.west, -180),
      east:  wraps ?  180 : Math.min(b.east, 180),
    };
    setCurrentBounds(nextBounds);
    onBoundsChange?.(nextBounds);
  }, [onBoundsChange]);

  useEffect(() => {
    if (loadError) onUnavailable?.();
  }, [loadError, onUnavailable]);

  // Pan + zoom when region filter changes
  useEffect(() => {
    if (!mapRef.current) return;
    if (loadedRegionRef.current === region) return;
    loadedRegionRef.current = region;
    const view = REGION_VIEW[region] ?? REGION_VIEW.dmv;
    mapRef.current.panTo(view.center);
    mapRef.current.setZoom(view.zoom);
  }, [region]);

  // Smoothly pan + zoom when focusTarget.seq changes (e.g. "Near Me" or search focus)
  useEffect(() => {
    if (!focusTarget || !mapRef.current) return;
    if (lastFocusSeqRef.current === focusTarget.seq) return;
    lastFocusSeqRef.current = focusTarget.seq;
    mapRef.current.panTo({ lat: focusTarget.lat, lng: focusTarget.lng });
    mapRef.current.setZoom(focusTarget.zoom ?? 11);
  }, [focusTarget]);

  const mapItems = useMemo(
    () => clusterWebRestaurants(restaurants, currentBounds, currentZoom, selected),
    [restaurants, currentBounds, currentZoom, selected],
  );

  const userDotIcon = useMemo(
    () => (isLoaded ? userLocationIcon() : undefined),
    [isLoaded],
  );

  const handleClusterClick = useCallback((c: MapClusterGroup) => {
    const map = mapRef.current;
    if (!map) return;

    const curZoom = map.getZoom() ?? currentZoom;
    const latSpan = c.maxLat - c.minLat;
    const lngSpan = c.maxLng - c.minLng;

    // Co-located pins: zoom straight in past the clustering threshold
    if (latSpan < 0.002 && lngSpan < 0.002) {
      map.panTo({ lat: c.lat, lng: c.lng });
      map.setZoom(Math.min(Math.max(curZoom + 2, 13), 16));
      return;
    }

    const padLat = Math.max(latSpan * 0.2, 0.004);
    const padLng = Math.max(lngSpan * 0.2, 0.004);
    const targetBounds = new window.google.maps.LatLngBounds(
      { lat: c.minLat - padLat, lng: c.minLng - padLng },
      { lat: c.maxLat + padLat, lng: c.maxLng + padLng },
    );
    map.fitBounds(targetBounds, 64);

    // Ensure every cluster tap makes visible zoom-in progress so it cleanly splits apart
    window.google.maps.event.addListenerOnce(map, "idle", () => {
      const afterZoom = map.getZoom();
      if (typeof afterZoom === "number" && afterZoom <= curZoom) {
        map.setZoom(Math.min(curZoom + 2, 14));
      }
    });
  }, [currentZoom]);

  if (loadError) {
    return (
      <div className="map-container flex items-center justify-center bg-[#f5f5f0]">
        <div className="text-center px-6">
          <p className="text-2xl mb-2">🗺️</p>
          <p className="font-semibold text-sm text-gray-700">Map unavailable</p>
          <p className="text-xs text-gray-400 mt-1">
            Enable <strong>Maps JavaScript API</strong> in Google Cloud Console
          </p>
        </div>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="map-container flex items-center justify-center bg-[#f5f5f0]">
        <div className="text-2xl animate-pulse">🗺️</div>
      </div>
    );
  }

  return (
    <div className="map-container">
      <GoogleMap
        mapContainerStyle={MAP_CONTAINER_STYLE}
        center={initialView.center}
        zoom={initialView.zoom}
        onLoad={onLoad}
        onIdle={onIdle}
        options={MAP_OPTIONS}
      >
        {userLocation && userDotIcon && (
          <Marker
            key="user-location"
            position={{ lat: userLocation.lat, lng: userLocation.lng }}
            icon={userDotIcon}
            clickable={false}
            title="Your location"
            zIndex={5}
          />
        )}

        {mapItems.map(item => {
          if (item.type === "cluster") {
            return (
              <Marker
                key={item.key}
                position={{ lat: item.lat, lng: item.lng }}
                icon={clusterIcon(item.count, item.hasHigh)}
                title={`${item.count} buffets — click to zoom in`}
                onClick={() => handleClusterClick(item)}
                zIndex={2}
              />
            );
          }

          const r = item.restaurant;
          const isSelected = selected === r.place_id;
          return (
            <Marker
              key={item.key}
              position={{ lat: r.lat, lng: r.lng }}
              icon={markerIcon(isSelected, r.buffet_score)}
              onClick={() => {
                onSelect(r.place_id);
                mapRef.current?.panTo({ lat: r.lat, lng: r.lng });
              }}
              zIndex={isSelected ? 20 : 1}
            />
          );
        })}
      </GoogleMap>
    </div>
  );
}
