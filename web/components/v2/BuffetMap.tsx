"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GoogleMap, Marker, useJsApiLoader } from "@react-google-maps/api";
import { Minus, Plus } from "lucide-react";
import { clusterWebRestaurants, type MapClusterGroup } from "@/lib/cluster";
import type { MapBounds, RestaurantSummary } from "@/lib/types";
import type { LatLng } from "./geo";
import type { Metro } from "./ui";
import type { Pan } from "./when";

export interface BuffetMapProps {
  rows: RestaurantSummary[];
  /** What each pin says about the day being looked at. */
  panOf: (r: RestaurantSummary) => Pan;
  /** Shown instead of restaurants: one marker per metro. */
  metros: Metro[] | null;
  selected: string | null;
  hovered: string | null;
  here: LatLng | null;
  /** The camera moves to `fit` whenever `fitKey` changes, and otherwise stays where the visitor left it. */
  fit: MapBounds | null;
  fitKey: string;
  onSelect: (placeId: string) => void;
  onMetro: (key: string) => void;
  /** The visitor moved the map by hand. */
  onMoved: (bounds: MapBounds) => void;
}

/** How much of the map's left side an open restaurant covers (the panel sits over the list on narrower windows). */
const covered = () => (window.innerWidth >= 1200 ? (document.querySelector(".bf-detail")?.clientWidth ?? 0) : 0);

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";

/** Google's map, or our own plot of the same pins if Google's can't load. */
export function BuffetMap(props: BuffetMapProps) {
  const [failed, setFailed] = useState(!KEY);
  return failed ? <PlainMap {...props} /> : <Google {...props} onFail={() => setFailed(true)} />;
}

// ── Pins ──────────────────────────────────────────────────────────────────────

const INK = "#12241B";
const TURMERIC = "#FFC220";

const svgUrl = (svg: string) => `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;

/** Pan-shaped: turmeric on a buffet day, white when we don't know, grey when there's none. */
function pinSvg(pan: Pan, label: string, active: boolean) {
  const [w, h] = active ? [50, 38] : [38, 28];
  const fill = active ? INK : pan === "on" ? TURMERIC : pan === "unknown" ? "#FFFFFF" : "#D3DBD6";
  const text = active ? TURMERIC : pan === "on" || pan === "unknown" ? INK : "#4C5F55";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect x="1" y="1" width="${w - 2}" height="${h - 7}" rx="6" fill="${fill}" stroke="${active ? "#fff" : INK}" stroke-width="${active ? 2 : 1.5}"/>
    <path d="M${w / 2 - 5} ${h - 6.6}h10l-5 5.6z" fill="${active ? "#fff" : INK}"/>
    <text x="${w / 2}" y="${(h - 6) / 2}" dy=".36em" text-anchor="middle" fill="${text}" font-size="${active ? 16 : 12.5}" font-weight="700" font-family="system-ui,sans-serif">${label}</text>
  </svg>`;
  return { url: svgUrl(svg), w, h };
}

/** Turmeric if any of them has a buffet on the day being looked at. */
function countSvg(count: number, lit = false) {
  const label = String(count);
  const w = 26 + label.length * 8;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="34" viewBox="0 0 ${w} 34">
    <rect x="1.5" y="1.5" width="${w - 3}" height="31" rx="9" fill="${lit ? TURMERIC : INK}" stroke="${lit ? INK : "#fff"}" stroke-width="2"/>
    <text x="${w / 2}" y="17" dy=".36em" text-anchor="middle" fill="${lit ? INK : "#fff"}" font-size="14" font-weight="700" font-family="system-ui,sans-serif">${label}</text>
  </svg>`;
  return { url: svgUrl(svg), w, h: 34 };
}

/** The clustering marks groups holding a score of 60 or more. Here that mark means "a buffet that day". */
function useLit(rows: RestaurantSummary[], panOf: (r: RestaurantSummary) => Pan) {
  return useMemo(() => rows.map(r => ({ ...r, buffet_score: panOf(r) === "on" ? 100 : 0 })), [rows, panOf]);
}

const ratingLabel = (r: RestaurantSummary) => (r.rating ? r.rating.toFixed(1) : "–");

// ── Google ────────────────────────────────────────────────────────────────────

const STYLE = [
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#5b6e64" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#f4f7f5" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#eaefec" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#bfd2d3" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#ffffff" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#d3ddd7" }] },
  { featureType: "road.arterial", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "road.local", elementType: "labels", stylers: [{ visibility: "off" }] },
];
const FILL = { width: "100%", height: "100%" };
const OPTIONS: google.maps.MapOptions = {
  styles: STYLE, disableDefaultUI: true, zoomControl: true, gestureHandling: "greedy", clickableIcons: false, maxZoom: 18, minZoom: 2,
};

function Google({ rows, panOf, metros, selected, hovered, here, fit, fitKey, onSelect, onMetro, onMoved, onFail }: BuffetMapProps & { onFail: () => void }) {
  const { isLoaded, loadError } = useJsApiLoader({ googleMapsApiKey: KEY });
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [view, setView] = useState<{ bounds: MapBounds; zoom: number } | null>(null);
  const byHand = useRef(false);

  useEffect(() => { if (loadError) onFail(); }, [loadError, onFail]);
  // A rejected key loads the script, then calls this global instead of failing.
  useEffect(() => {
    const w = window as unknown as { gm_authFailure?: () => void };
    const before = w.gm_authFailure;
    w.gm_authFailure = onFail;
    return () => { w.gm_authFailure = before; };
  }, [onFail]);

  const fitted = useRef("");
  useEffect(() => {
    if (!map || !fit || fitted.current === fitKey) return;
    fitted.current = fitKey;
    map.fitBounds(fit, 36);
  }, [map, fit, fitKey]);

  // Bring an opened restaurant into view, clear of its own panel, without changing the zoom.
  const target = selected ? rows.find(r => r.place_id === selected) : undefined;
  useEffect(() => {
    const b = map?.getBounds()?.toJSON();
    if (!map || !target || !b) return;
    const left = covered();
    const x = ((target.lng - b.west) / (b.east - b.west)) * map.getDiv().clientWidth;
    if (map.getBounds()?.contains(target) && x > left + 30) return;
    map.panTo(target);
    if (left) map.panBy(-left / 2, 0);
  }, [map, target]);

  const onIdle = useCallback(() => {
    const b = map?.getBounds()?.toJSON();
    const zoom = map?.getZoom();
    if (!b || zoom === undefined) return;
    const wraps = b.east <= b.west;
    const bounds = { south: Math.max(b.south, -90), north: Math.min(b.north, 90), west: wraps ? -180 : b.west, east: wraps ? 180 : b.east };
    setView({ bounds, zoom });
    if (byHand.current) { byHand.current = false; onMoved(bounds); }
  }, [map, onMoved]);

  const lit = useLit(rows, panOf);
  const items = useMemo(
    () => (view && !metros ? clusterWebRestaurants(lit, view.bounds, view.zoom, selected) : []),
    [lit, view, selected, metros],
  );
  const icon = (i: { url: string; w: number; h: number }, middle = false) => ({
    url: i.url, scaledSize: new google.maps.Size(i.w, i.h), anchor: new google.maps.Point(i.w / 2, middle ? i.h / 2 : i.h),
  });
  const openCluster = (c: MapClusterGroup) => {
    if (!map) return;
    byHand.current = true;
    const zoom = map.getZoom() ?? 10;
    if (c.maxLat - c.minLat < 0.002 && c.maxLng - c.minLng < 0.002) { map.panTo(c); map.setZoom(Math.min(zoom + 3, 17)); return; }
    map.fitBounds({ south: c.minLat, north: c.maxLat, west: c.minLng, east: c.maxLng }, 90);
    google.maps.event.addListenerOnce(map, "idle", () => { if ((map.getZoom() ?? 0) <= zoom) map.setZoom(zoom + 2); });
  };

  if (!isLoaded) return <div className="bf-map is-loading" role="status">Loading the map…</div>;
  return (
    <div className="bf-map">
      <GoogleMap mapContainerStyle={FILL} options={OPTIONS} onLoad={m => { m.setCenter({ lat: 40, lng: -40 }); m.setZoom(3); setMap(m); }} onIdle={onIdle} onDragStart={() => { byHand.current = true; }}>
        {metros?.map(m => (
          <Marker key={m.key} position={m} icon={icon(countSvg(m.count), true)} title={`${m.label}: ${m.count} buffets`} onClick={() => onMetro(m.key)} />
        ))}
        {here && (
          <Marker position={here} clickable={false} zIndex={3} title="You are here"
            icon={{ path: google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: "#1F6FEB", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 }} />
        )}
        {items.map(item => {
          if (item.type === "cluster")
            return <Marker key={item.key} position={item} icon={icon(countSvg(item.count, item.hasHigh), true)} title={`${item.count} buffets. Zoom in`} onClick={() => openCluster(item)} zIndex={2} />;
          const r = item.restaurant;
          const active = r.place_id === selected || r.place_id === hovered;
          return (
            <Marker key={item.key} position={r} title={r.name} zIndex={active ? 20 : panOf(r) === "on" ? 5 : 1}
              icon={icon(pinSvg(panOf(r), ratingLabel(r), active))} onClick={() => onSelect(r.place_id)} />
          );
        })}
      </GoogleMap>
    </div>
  );
}

// ── Without Google ────────────────────────────────────────────────────────────

const project = ({ lat, lng }: LatLng) => {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return { x: (lng + 180) / 360, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) };
};
const unproject = (x: number, y: number): LatLng => ({
  lng: x * 360 - 180,
  lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI,
});

/** The pins in their true positions on a blank sheet. It can be dragged and zoomed like a map. */
function PlainMap({ rows, panOf, metros, selected, hovered, here, fit, fitKey, onSelect, onMetro, onMoved }: BuffetMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [cam, setCam] = useState<{ x: number; y: number; zoom: number } | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    o.observe(box.current);
    return () => o.disconnect();
  }, []);

  const camFor = useCallback((b: MapBounds, pad: number) => {
    const a = project({ lat: b.north, lng: b.west });
    const z = project({ lat: b.south, lng: b.east });
    const zoom = Math.log2(Math.min((size.w - pad * 2) / Math.max(z.x - a.x, 1e-6), (size.h - pad * 2) / Math.max(z.y - a.y, 1e-6)) / 256);
    return { x: (a.x + z.x) / 2, y: (a.y + z.y) / 2, zoom: Math.max(0.5, Math.min(16, zoom)) };
  }, [size]);

  const fitted = useRef("");
  useEffect(() => {
    if (!fit || !size.w || fitted.current === fitKey) return;
    fitted.current = fitKey;
    setCam(camFor(fit, 44));
  }, [fit, fitKey, size, camFor]);

  const scale = cam ? 256 * 2 ** cam.zoom : 1;
  const at = (p: LatLng) => {
    const q = project(p);
    return { left: (q.x - cam!.x) * scale + size.w / 2, top: (q.y - cam!.y) * scale + size.h / 2 };
  };
  // As on Google's map: an opened restaurant is brought into view, clear of its own panel.
  const target = selected ? rows.find(r => r.place_id === selected) : undefined;
  const seen = useRef("");
  useEffect(() => {
    if (!target) { seen.current = ""; return; }
    if (!cam || seen.current === target.place_id) return;
    seen.current = target.place_id;
    const left = covered(), p = at(target);
    if (p.left > left + 30 && p.left < size.w - 30 && p.top > 20 && p.top < size.h - 20) return;
    const q = project(target);
    setCam({ ...cam, x: q.x - left / 2 / scale, y: q.y });
  }); // `at` depends on every render's camera
  const boundsFor = (c: { x: number; y: number; zoom: number }): MapBounds => {
    const s = 256 * 2 ** c.zoom;
    const nw = unproject(c.x - size.w / 2 / s, c.y - size.h / 2 / s);
    const se = unproject(c.x + size.w / 2 / s, c.y + size.h / 2 / s);
    return { north: nw.lat, west: Math.max(-180, nw.lng), south: se.lat, east: Math.min(180, se.lng) };
  };
  const zoomBy = (d: number) => {
    if (!cam) return;
    const next = { ...cam, zoom: Math.max(0.5, Math.min(16, cam.zoom + d)) };
    setCam(next);
    onMoved(boundsFor(next));
  };

  const lit = useLit(rows, panOf);
  const items = cam && !metros ? clusterWebRestaurants(lit, boundsFor(cam), cam.zoom, selected) : [];

  return (
    <div className="bf-map is-plain">
      <div
        ref={box} className="bf-plain" style={cam ? { backgroundPosition: `${-cam.x * scale % 48}px ${-cam.y * scale % 48}px` } : undefined}
        onPointerDown={e => { drag.current = { x: e.clientX, y: e.clientY, moved: false }; }}
        onPointerMove={e => {
          const d = drag.current;
          if (!d || !cam) return;
          const dx = e.clientX - d.x, dy = e.clientY - d.y;
          if (!d.moved && Math.hypot(dx, dy) < 5) return;
          if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, moved: true };
          setCam({ ...cam, x: cam.x - dx / scale, y: cam.y - dy / scale });
        }}
        onPointerUp={() => { if (drag.current?.moved && cam) onMoved(boundsFor(cam)); drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
      >
        {cam && metros?.map(m => (
          <button key={m.key} type="button" className="bf-dot is-count" style={at(m)} onClick={() => onMetro(m.key)} title={m.label} aria-label={`${m.label}: ${m.count} buffets`}>{m.count}</button>
        ))}
        {cam && here && <span className="bf-here" style={at(here)} title="You are here" />}
        {items.map(item => {
          if (item.type === "cluster") {
            return (
              <button key={item.key} type="button" className={`bf-dot is-count${item.hasHigh ? " has-on" : ""}`} style={at(item)} aria-label={`${item.count} buffets. Zoom in`}
                onClick={() => {
                  const next = camFor({ south: item.minLat, north: item.maxLat, west: item.minLng, east: item.maxLng }, 90);
                  setCam({ ...next, zoom: Math.max(next.zoom, cam!.zoom + 1) });
                }}>{item.count}</button>
            );
          }
          const r = item.restaurant;
          const active = r.place_id === selected || r.place_id === hovered;
          return (
            <button key={item.key} type="button" className={`bf-dot is-${panOf(r)}${active ? " is-active" : ""}`} style={at(r)}
              onClick={() => onSelect(r.place_id)} title={r.name} aria-label={r.name}>{ratingLabel(r)}</button>
          );
        })}
      </div>
      <p className="bf-plain-note">The street map didn’t load. Pins are in their real positions.</p>
      <div className="bf-zoom">
        <button type="button" onClick={() => zoomBy(1)} aria-label="Zoom in"><Plus size={20} aria-hidden="true" /></button>
        <button type="button" onClick={() => zoomBy(-1)} aria-label="Zoom out"><Minus size={20} aria-hidden="true" /></button>
      </div>
    </div>
  );
}
