// Single source of truth for which restaurants belong to which region (metro).
// Used by the restaurants API (Neon + local-JSON paths), /buffets/[region],
// /restaurant/[place_id] and the sitemap.
//
// A restaurant is in a region when its `state` is one of the region's states AND,
// if the region has `boxes`, its coordinates fall inside at least one of them.
// Metros that share a state must have disjoint boxes.

/** Bounding box; every edge is optional. Mins are inclusive, maxes exclusive. */
export interface Box {
  minLat?: number;
  maxLat?: number;
  minLng?: number;
  maxLng?: number;
}

export interface RegionDef {
  /** State abbreviations as stored in the DB / JSON */
  states: string[];
  /** Omit when the region owns its states outright */
  boxes?: Box[];
  /** web/data/{file}_buffets.json / {file}_all.json (also the scraper + seed keys) */
  files: string[];
}

// TX split: Dallas north of 31.5°; south of it Houston is east of −96.5°, and west of
//   that Austin (≈30.3) / San Antonio (≈29.4) split at 29.85° (San Marcos | New Braunfels).
// CA split: San Diego < 33.4°, LA [33.4°, 35.0°), Central Valley [35.0°, 36.0°) +
//   ([36.0°, 38.2°) east of −121.45°), Bay Area ([36.0°, 38.2°) west of −121.45°) +
//   (≥ 38.2° west of −121.9°), Sacramento ≥ 38.2° east of −121.9°.
// FL split: Miami < 27.2°; [27.2°, 29.4°) splits Tampa (< −81.85°) / Orlando (≥ −81.85°);
//   Jacksonville ≥ 29.4°.
// OH/KY split: Louisville (< 38.6° KY), Cincinnati ([38.6°, 39.6°) OH+KY), Columbus ([39.6°, 40.8°) OH), Cleveland (≥ 40.8° OH).
// NC split: Charlotte west of −80.0° (plus its South Carolina suburbs), Raleigh–Durham east.
// PA split: Pittsburgh west of −77.5°, Philadelphia east.
// NY split: NYC south of 41.8°, Upstate NY (Buffalo/Rochester/Syracuse/Albany) north.
// WA/OR split: Seattle north of 46.5°, Portland (OR + Vancouver WA) south.
// IL/MO/KS split: Chicago north of 40.0° (IL), St. Louis south of 40.0° & east of −92.5° (MO + Metro East IL),
//   Kansas City west of −92.5° (MO + KS).
// TN split: Memphis west of −88.5°, Nashville east.
// AZ split: Tucson south of 32.8°, Phoenix north.
// Canada ON split: Toronto/GTA west of −77.5°, Ottawa east.
// Canada AB split: Calgary south of 52.3°, Edmonton north.
export const REGION_DEFS: Record<string, RegionDef> = {
  dmv:         { states: ["MD", "VA", "DC"], files: ["maryland", "virginia", "dc"] },
  boston:      { states: ["MA"], files: ["massachusetts"] },
  nyc:         { states: ["NY"], files: ["new_york"],     boxes: [{ maxLat: 41.8 }] },
  philly:      { states: ["PA"], files: ["philadelphia"], boxes: [{ minLng: -77.5 }] },
  nj:          { states: ["NJ"], files: ["new_jersey"] },
  chicago:     { states: ["IL"], files: ["illinois"],     boxes: [{ minLat: 40.0 }] },
  seattle:     { states: ["WA"], files: ["washington"],   boxes: [{ minLat: 46.5 }] },
  la:          { states: ["CA"], files: ["los_angeles"],  boxes: [{ minLat: 33.4, maxLat: 35.0 }] },
  dallas:      { states: ["TX"], files: ["dallas"],       boxes: [{ minLat: 31.5 }] },
  houston:     { states: ["TX"], files: ["houston"],      boxes: [{ maxLat: 31.5, minLng: -96.5 }] },
  miami:       { states: ["FL"], files: ["miami"],        boxes: [{ maxLat: 27.2 }] },
  atlanta:     { states: ["GA"], files: ["atlanta"] },
  bayarea:     { states: ["CA"], files: ["bay_area"],     boxes: [{ minLat: 36, maxLat: 38.2, maxLng: -121.45 }, { minLat: 38.2, maxLng: -121.9 }] },
  phoenix:     { states: ["AZ"], files: ["phoenix"],      boxes: [{ minLat: 32.8 }] },
  columbus:    { states: ["OH"], files: ["columbus"],     boxes: [{ minLat: 39.6, maxLat: 40.8 }] },
  cincinnati:  { states: ["OH", "KY"], files: ["cincinnati"], boxes: [{ minLat: 38.6, maxLat: 39.6 }] }, // metro straddles the Ohio River
  cleveland:   { states: ["OH"], files: ["cleveland"],    boxes: [{ minLat: 40.8 }] },
  austin:      { states: ["TX"], files: ["austin"],       boxes: [{ minLat: 29.85, maxLat: 31.5, maxLng: -96.5 }] },
  sanantonio:  { states: ["TX"], files: ["san_antonio"],  boxes: [{ maxLat: 29.85, maxLng: -96.5 }] },
  sandiego:    { states: ["CA"], files: ["san_diego"],    boxes: [{ maxLat: 33.4 }] },
  sacramento:  { states: ["CA"], files: ["sacramento"],   boxes: [{ minLat: 38.2, minLng: -121.9 }] },
  lasvegas:    { states: ["NV"], files: ["las_vegas"] },
  detroit:     { states: ["MI"], files: ["detroit"] },
  minneapolis: { states: ["MN"], files: ["minneapolis"] },
  denver:      { states: ["CO"], files: ["denver"] },
  tampa:       { states: ["FL"], files: ["tampa"],        boxes: [{ minLat: 27.2, maxLat: 29.4, maxLng: -81.85 }] },
  orlando:     { states: ["FL"], files: ["orlando"],      boxes: [{ minLat: 27.2, maxLat: 29.4, minLng: -81.85 }] },
  charlotte:   { states: ["NC", "SC"], files: ["charlotte"], boxes: [{ maxLng: -80.0 }] }, // metro crosses into SC (Fort Mill, Rock Hill)
  raleigh:     { states: ["NC"], files: ["raleigh"],      boxes: [{ minLng: -80.0 }] },
  indianapolis:{ states: ["IN"], files: ["indianapolis"] },
  pittsburgh:  { states: ["PA"], files: ["pittsburgh"],   boxes: [{ maxLng: -77.5 }] },
  portland:    { states: ["OR", "WA"], files: ["portland"], boxes: [{ maxLat: 46.5 }] }, // metro crosses into Vancouver WA
  stlouis:     { states: ["MO", "IL"], files: ["st_louis"], boxes: [{ maxLat: 40.0, minLng: -92.5 }] }, // metro crosses into Metro East IL
  kansascity:  { states: ["MO", "KS"], files: ["kansas_city"], boxes: [{ maxLng: -92.5 }] }, // metro straddles MO/KS border
  nashville:   { states: ["TN"], files: ["nashville"],    boxes: [{ minLng: -88.5 }] },
  saltlakecity:{ states: ["UT"], files: ["salt_lake_city"] },
  ct:          { states: ["CT"], files: ["connecticut"] },
  nh:          { states: ["NH"], files: ["new_hampshire"] },
  milwaukee:   { states: ["WI"], files: ["milwaukee"] },
  jacksonville:{ states: ["FL"], files: ["jacksonville"], boxes: [{ minLat: 29.4 }] },
  centralvalley:{ states: ["CA"], files: ["central_valley"], boxes: [{ minLat: 35.0, maxLat: 36.0 }, { minLat: 36.0, maxLat: 38.2, minLng: -121.45 }] },
  upstateny:   { states: ["NY"], files: ["upstate_ny"],   boxes: [{ minLat: 41.8 }] },
  neworleans:  { states: ["LA"], files: ["new_orleans"] },
  oklahomacity:{ states: ["OK"], files: ["oklahoma_city"] },
  louisville:  { states: ["KY"], files: ["louisville"],   boxes: [{ maxLat: 38.6 }] },
  memphis:     { states: ["TN"], files: ["memphis"],      boxes: [{ maxLng: -88.5 }] },
  omaha:       { states: ["NE"], files: ["omaha"] },
  tucson:      { states: ["AZ"], files: ["tucson"],       boxes: [{ maxLat: 32.8 }] },
  albuquerque: { states: ["NM"], files: ["albuquerque"] },
  birmingham:  { states: ["AL"], files: ["birmingham"] },
  toronto:     { states: ["ON"], files: ["toronto"],      boxes: [{ maxLng: -77.5 }] },
  vancouver:   { states: ["BC"], files: ["vancouver"] },
  calgary:     { states: ["AB"], files: ["calgary"],      boxes: [{ maxLat: 52.3 }] },
  edmonton:    { states: ["AB"], files: ["edmonton"],     boxes: [{ minLat: 52.3 }] },
  ottawa:      { states: ["ON"], files: ["ottawa"],       boxes: [{ minLng: -77.5 }] },
  montreal:    { states: ["QC"], files: ["montreal"] },
  winnipeg:    { states: ["MB"], files: ["winnipeg"] },
  // ── United Kingdom (all state="UK", partitioned by disjoint lat/lng boxes) ──
  london:       { states: ["UK"], files: ["london"],        boxes: [{ maxLat: 52.1, minLng: -1.55 }] },
  birminghamuk: { states: ["UK"], files: ["birmingham_uk"], boxes: [{ minLat: 52.1, maxLat: 52.75, maxLng: -1.40 }, { minLat: 52.75, maxLat: 53.1, maxLng: -1.65 }] },
  manchester:   { states: ["UK"], files: ["manchester"],    boxes: [{ minLat: 53.1, maxLat: 54.5, minLng: -2.65, maxLng: -1.92 }] },
  leeds:        { states: ["UK"], files: ["leeds"],         boxes: [{ minLat: 53.1, maxLat: 54.5, minLng: -1.92 }] },
  leicester:    { states: ["UK"], files: ["leicester"],     boxes: [{ minLat: 52.1, maxLat: 52.75, minLng: -1.40 }, { minLat: 52.75, maxLat: 53.1, minLng: -1.65 }] },
  glasgow:      { states: ["UK"], files: ["glasgow"],       boxes: [{ minLat: 55.2, maxLng: -3.7 }] },
  edinburgh:    { states: ["UK"], files: ["edinburgh"],     boxes: [{ minLat: 55.2, minLng: -3.7 }] },
  liverpool:    { states: ["UK"], files: ["liverpool"],     boxes: [{ minLat: 53.1, maxLat: 54.5, maxLng: -2.65 }] },
  bristol:      { states: ["UK"], files: ["bristol"],       boxes: [{ maxLat: 52.1, maxLng: -1.55 }] },
  newcastle:    { states: ["UK"], files: ["newcastle"],     boxes: [{ minLat: 54.5, maxLat: 55.2 }] },
  // ── Singapore (state="SG", one region for the whole country) ──
  singapore:    { states: ["SG"], files: ["singapore"] },
};

export const REGION_KEYS = Object.keys(REGION_DEFS);

/** Every data file, in seed order (same order as web/scripts/seed.ts). */
export const ALL_REGION_FILES = REGION_KEYS.flatMap(k => REGION_DEFS[k].files);

type Located = { state?: string | null; lat?: number | null; lng?: number | null };

function inBox(r: Located, b: Box): boolean {
  if (r.lat == null || r.lng == null) return false;
  return (b.minLat === undefined || r.lat >= b.minLat)
      && (b.maxLat === undefined || r.lat <  b.maxLat)
      && (b.minLng === undefined || r.lng >= b.minLng)
      && (b.maxLng === undefined || r.lng <  b.maxLng);
}

/** Coordinates only — true for regions without boxes and for unknown region keys. */
export function inRegionBounds(r: Located, region: string): boolean {
  const boxes = REGION_DEFS[region]?.boxes;
  return !boxes || boxes.some(b => inBox(r, b));
}

/** State + coordinates. */
export function inRegion(r: Located, region: string): boolean {
  const def = REGION_DEFS[region];
  return !!def && def.states.includes(r.state?.toUpperCase() ?? "") && inRegionBounds(r, region);
}

/** The region a restaurant belongs to, if any. */
export function regionFor(r: Located): string | undefined {
  return REGION_KEYS.find(k => inRegion(r, k));
}
