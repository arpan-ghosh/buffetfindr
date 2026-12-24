// Single source of truth for the regions the app offers.
//
// To add a region, append ONE entry to REGIONS below. The region picker, the map
// pan/zoom target and the API `state` param are all derived from it.
//   key    — the `state` value understood by /api/restaurants (REGION_STATES in web)
//   label  — short name shown on the region button and in the picker
//   hint   — optional secondary line in the picker (also searchable)
//   group  — picker section; must be one of REGION_GROUPS
//   lat/lng/delta — map centre and span (degrees) to fly to when selected
//   aliases — optional extra search terms ("sf", "maryland", …)

export const REGION_GROUPS = ["Northeast", "Midwest", "South", "West", "Canada", "United Kingdom", "Singapore"] as const;
export type RegionGroup = (typeof REGION_GROUPS)[number];

export interface RegionDef {
  key: string;
  label: string;
  hint?: string;
  group: RegionGroup;
  lat: number;
  lng: number;
  delta: number;
  aliases?: string[];
}

export const ALL_REGION_KEY = "all";

/** Map view for the "All regions" selection (US & Canada). */
// Wide enough to keep both Vancouver/Seattle (-123°) and Montreal/Boston (-71°) on a portrait screen.
export const ALL_VIEW = { lat: 42.0, lng: -96.5, delta: 62 };

export const REGIONS: RegionDef[] = [
  // ── Northeast ──
  { key: "boston",     label: "Boston",       hint: "Massachusetts",               group: "Northeast", lat: 42.36, lng: -71.06,  delta: 0.7, aliases: ["ma", "cambridge"] },
  { key: "ct",         label: "Connecticut",  hint: "Hartford, New Haven & Stamford", group: "Northeast", lat: 41.52, lng: -72.85, delta: 1.2, aliases: ["ct", "hartford", "new haven", "stamford", "norwalk"] },
  { key: "nh",         label: "New Hampshire", hint: "Manchester, Nashua, Salem & Hanover", group: "Northeast", lat: 43.15, lng: -71.50, delta: 1.5, aliases: ["nh", "new hampshire", "manchester", "nashua", "salem", "concord", "hanover", "portsmouth"] },
  { key: "nyc",        label: "NYC",          hint: "New York City & Long Island", group: "Northeast", lat: 40.73, lng: -73.95,  delta: 0.6, aliases: ["ny", "new york", "manhattan", "queens", "brooklyn"] },
  { key: "upstateny",  label: "Upstate NY",   hint: "Buffalo, Rochester, Syracuse & Albany", group: "Northeast", lat: 42.90, lng: -76.50, delta: 3.5, aliases: ["ny", "new york", "buffalo", "rochester", "syracuse", "albany", "ithaca"] },
  { key: "nj",         label: "New Jersey",   hint: "Edison, Jersey City & more",  group: "Northeast", lat: 40.45, lng: -74.35,  delta: 1.2, aliases: ["nj", "newark", "iselin"] },
  { key: "philly",     label: "Philadelphia", hint: "Eastern Pennsylvania",        group: "Northeast", lat: 39.95, lng: -75.25,  delta: 0.7, aliases: ["philly", "pa"] },
  { key: "pittsburgh", label: "Pittsburgh",   hint: "Western Pennsylvania",        group: "Northeast", lat: 40.44, lng: -80.00,  delta: 0.8, aliases: ["pa", "pennsylvania", "monroeville", "oakland"] },
  { key: "dmv",        label: "DMV",          hint: "DC, Maryland & N. Virginia",  group: "Northeast", lat: 38.95, lng: -77.1,   delta: 1.2, aliases: ["washington dc", "md", "va", "baltimore", "arlington"] },

  // ── Midwest ──
  { key: "chicago",      label: "Chicago",      hint: "Illinois",             group: "Midwest", lat: 41.95, lng: -87.78, delta: 1.0, aliases: ["il", "schaumburg", "naperville"] },
  { key: "columbus",     label: "Columbus",     hint: "Ohio",                 group: "Midwest", lat: 40.02, lng: -83.01, delta: 0.8, aliases: ["oh"] },
  { key: "cincinnati",   label: "Cincinnati",   hint: "Ohio & N. Kentucky",   group: "Midwest", lat: 39.25, lng: -84.45, delta: 0.8, aliases: ["oh", "ky"] },
  { key: "cleveland",    label: "Cleveland",    hint: "Ohio",                 group: "Midwest", lat: 41.48, lng: -81.70, delta: 0.8, aliases: ["oh", "akron"] },
  { key: "detroit",      label: "Detroit",      hint: "Michigan",             group: "Midwest", lat: 42.47, lng: -83.25, delta: 0.8, aliases: ["mi", "troy", "novi", "canton"] },
  { key: "indianapolis", label: "Indianapolis", hint: "Indiana",              group: "Midwest", lat: 39.83, lng: -86.16, delta: 0.8, aliases: ["in", "indy", "carmel", "fishers"] },
  { key: "milwaukee",    label: "Milwaukee",    hint: "Wisconsin",            group: "Midwest", lat: 43.04, lng: -88.00, delta: 0.8, aliases: ["wi", "wisconsin", "brookfield", "wauwatosa"] },
  { key: "minneapolis",  label: "Twin Cities",  hint: "Minneapolis–St. Paul", group: "Midwest", lat: 44.94, lng: -93.27, delta: 0.8, aliases: ["mn", "minnesota", "minneapolis", "st paul"] },
  { key: "stlouis",      label: "St. Louis",    hint: "Missouri & Metro East",group: "Midwest", lat: 38.64, lng: -90.35, delta: 0.8, aliases: ["mo", "missouri", "chesterfield", "stl"] },
  { key: "kansascity",   label: "Kansas City",  hint: "Missouri & Kansas",    group: "Midwest", lat: 39.02, lng: -94.64, delta: 0.8, aliases: ["mo", "ks", "kansas", "overland park", "olathe", "kc"] },
  { key: "omaha",        label: "Omaha",        hint: "Nebraska",             group: "Midwest", lat: 41.20, lng: -96.15, delta: 1.0, aliases: ["ne", "nebraska", "lincoln"] },

  // ── South ──
  { key: "atlanta",    label: "Atlanta",     hint: "Georgia",         group: "South", lat: 33.90, lng: -84.30, delta: 0.9, aliases: ["ga"] },
  { key: "nashville",    label: "Nashville",     hint: "Tennessee",          group: "South", lat: 36.12, lng: -86.78, delta: 0.8, aliases: ["tn", "tennessee", "brentwood", "franklin"] },
  { key: "memphis",      label: "Memphis",       hint: "West Tennessee",     group: "South", lat: 35.13, lng: -89.86, delta: 0.8, aliases: ["tn", "tennessee", "germantown", "cordova"] },
  { key: "louisville",   label: "Louisville",    hint: "Kentucky",           group: "South", lat: 38.20, lng: -85.62, delta: 1.2, aliases: ["ky", "kentucky", "lexington"] },
  { key: "birmingham",   label: "Birmingham, AL", hint: "Alabama",           group: "South", lat: 33.75, lng: -86.78, delta: 1.6, aliases: ["al", "alabama", "hoover", "huntsville"] },
  { key: "miami",      label: "Miami",       hint: "South Florida",   group: "South", lat: 25.85, lng: -80.25, delta: 0.8, aliases: ["fl", "fort lauderdale"] },
  { key: "dallas",     label: "Dallas",      hint: "Dallas–Fort Worth", group: "South", lat: 32.92, lng: -96.85, delta: 0.9, aliases: ["tx", "texas", "dfw", "plano", "irving", "frisco"] },
  { key: "houston",    label: "Houston",     hint: "Texas",           group: "South", lat: 29.72, lng: -95.50, delta: 0.9, aliases: ["tx", "sugar land"] },
  { key: "austin",     label: "Austin",      hint: "Texas",           group: "South", lat: 30.38, lng: -97.74, delta: 0.8, aliases: ["tx", "texas", "round rock", "cedar park"] },
  { key: "sanantonio", label: "San Antonio", hint: "Texas",           group: "South", lat: 29.52, lng: -98.52, delta: 0.7, aliases: ["tx", "texas"] },
  { key: "tampa",      label: "Tampa",       hint: "Tampa Bay",       group: "South", lat: 27.98, lng: -82.50, delta: 0.8, aliases: ["fl", "florida", "st petersburg", "clearwater"] },
  { key: "orlando",      label: "Orlando",       hint: "Central Florida",    group: "South", lat: 28.52, lng: -81.40, delta: 0.8, aliases: ["fl", "florida", "kissimmee"] },
  { key: "jacksonville", label: "Jacksonville",  hint: "Northeast Florida",  group: "South", lat: 30.26, lng: -81.60, delta: 0.9, aliases: ["fl", "florida", "jax", "st augustine"] },
  { key: "neworleans",   label: "New Orleans",   hint: "South Louisiana",    group: "South", lat: 30.05, lng: -90.35, delta: 1.2, aliases: ["la", "louisiana", "nola", "metairie", "baton rouge"] },
  { key: "oklahomacity", label: "Oklahoma City", hint: "Central Oklahoma",   group: "South", lat: 35.47, lng: -97.52, delta: 0.9, aliases: ["ok", "oklahoma", "okc", "edmond", "norman"] },
  { key: "charlotte",  label: "Charlotte",   hint: "North Carolina",  group: "South", lat: 35.22, lng: -80.80, delta: 0.9, aliases: ["nc", "sc", "fort mill"] },
  { key: "raleigh",    label: "Raleigh",     hint: "Raleigh–Durham",  group: "South", lat: 35.84, lng: -78.82, delta: 0.7, aliases: ["nc", "durham", "cary", "morrisville"] },

  // ── West ──
  { key: "seattle",      label: "Seattle",        hint: "Washington",               group: "West", lat: 47.62, lng: -122.20, delta: 1.0, aliases: ["wa", "bellevue", "redmond"] },
  { key: "portland",     label: "Portland",       hint: "Oregon & Vancouver WA",    group: "West", lat: 45.52, lng: -122.68, delta: 0.8, aliases: ["or", "oregon", "beaverton", "hillsboro", "pdx"] },
  { key: "bayarea",      label: "Bay Area",       hint: "San Francisco & San Jose", group: "West", lat: 37.50, lng: -122.05, delta: 0.9, aliases: ["sf", "ca", "california", "fremont", "sunnyvale", "oakland"] },
  { key: "la",           label: "Los Angeles",    hint: "Southern California",      group: "West", lat: 33.95, lng: -118.10, delta: 1.2, aliases: ["la", "ca", "california", "artesia", "orange county"] },
  { key: "phoenix",       label: "Phoenix",        hint: "Arizona",                  group: "West", lat: 33.45, lng: -111.99, delta: 0.9, aliases: ["az", "tempe", "chandler"] },
  { key: "tucson",        label: "Tucson",         hint: "Southern Arizona",         group: "West", lat: 32.25, lng: -110.94, delta: 0.8, aliases: ["az", "arizona", "oro valley"] },
  { key: "albuquerque",   label: "Albuquerque",    hint: "New Mexico",               group: "West", lat: 35.25, lng: -106.45, delta: 1.2, aliases: ["nm", "new mexico", "abq", "santa fe"] },
  { key: "sandiego",     label: "San Diego",      hint: "Southern California",      group: "West", lat: 32.92, lng: -117.15, delta: 0.9, aliases: ["ca", "california", "mira mesa"] },
  { key: "sacramento",    label: "Sacramento",     hint: "Northern California",      group: "West", lat: 38.60, lng: -121.40, delta: 0.8, aliases: ["ca", "california", "roseville", "folsom"] },
  { key: "centralvalley", label: "Central Valley", hint: "Fresno, Bakersfield & Modesto", group: "West", lat: 36.75, lng: -119.78, delta: 2.8, aliases: ["ca", "california", "fresno", "bakersfield", "modesto", "stockton", "visalia", "clovis"] },
  { key: "lasvegas",     label: "Las Vegas",      hint: "Nevada",                   group: "West", lat: 36.13, lng: -115.17, delta: 0.6, aliases: ["nv", "vegas", "henderson"] },
  { key: "saltlakecity", label: "Salt Lake City", hint: "Utah",                     group: "West", lat: 40.66, lng: -111.89, delta: 0.9, aliases: ["ut", "utah", "slc", "sandy", "lehi", "provo"] },
  { key: "denver",       label: "Denver",         hint: "Colorado",                 group: "West", lat: 39.71, lng: -104.96, delta: 0.8, aliases: ["co", "aurora", "boulder"] },
  // ── Canada ──
  { key: "toronto",      label: "Toronto",        hint: "GTA, Brampton & Mississauga", group: "Canada", lat: 43.68, lng: -79.55,  delta: 1.0, aliases: ["on", "ontario", "gta", "brampton", "mississauga", "scarborough", "markham", "oakville", "hamilton", "canada"] },
  { key: "vancouver",    label: "Vancouver",      hint: "Surrey, Burnaby & Lower Mainland", group: "Canada", lat: 49.18, lng: -122.90, delta: 0.9, aliases: ["bc", "british columbia", "surrey", "burnaby", "richmond", "abbotsford", "langley", "canada"] },
  { key: "calgary",      label: "Calgary",        hint: "Southern Alberta",         group: "Canada", lat: 51.05, lng: -114.07, delta: 0.7, aliases: ["ab", "alberta", "yyc", "airdrie", "canada"] },
  { key: "edmonton",     label: "Edmonton",       hint: "Northern Alberta",         group: "Canada", lat: 53.54, lng: -113.49, delta: 0.7, aliases: ["ab", "alberta", "yeg", "sherwood park", "canada"] },
  { key: "ottawa",       label: "Ottawa",         hint: "Eastern Ontario",          group: "Canada", lat: 45.38, lng: -75.70,  delta: 0.8, aliases: ["on", "ontario", "kanata", "barrhaven", "nepean", "orleans", "canada"] },
  { key: "montreal",     label: "Montreal",       hint: "Greater Montreal, Quebec", group: "Canada", lat: 45.52, lng: -73.62,  delta: 0.8, aliases: ["qc", "quebec", "laval", "brossard", "parc-extension", "canada"] },
  { key: "winnipeg",     label: "Winnipeg",       hint: "Manitoba",                 group: "Canada", lat: 49.89, lng: -97.14,  delta: 0.7, aliases: ["mb", "manitoba", "canada"] },
  // ── United Kingdom ──
  { key: "london",       label: "London",         hint: "Greater London, Southall & Wembley", group: "United Kingdom", lat: 51.51, lng: -0.15,  delta: 0.9, aliases: ["uk", "england", "southall", "wembley", "harrow", "ilford", "tooting", "brick lane", "slough", "reading", "croydon"] },
  { key: "birminghamuk", label: "Birmingham, UK", hint: "Balti Triangle & West Midlands",     group: "United Kingdom", lat: 52.50, lng: -1.89,  delta: 0.8, aliases: ["uk", "england", "west midlands", "wolverhampton", "coventry", "walsall", "solihull", "balti"] },
  { key: "manchester",   label: "Manchester",     hint: "Curry Mile, Oldham & Bolton",        group: "United Kingdom", lat: 53.50, lng: -2.25,  delta: 0.8, aliases: ["uk", "england", "rusholme", "curry mile", "oldham", "bolton", "stockport", "blackburn"] },
  { key: "leeds",        label: "Leeds & Bradford", hint: "Bradford, Leeds & Sheffield",      group: "United Kingdom", lat: 53.72, lng: -1.55,  delta: 1.0, aliases: ["uk", "england", "yorkshire", "bradford", "sheffield", "huddersfield", "york"] },
  { key: "leicester",    label: "Leicester",      hint: "Golden Mile, Nottingham & Derby",    group: "United Kingdom", lat: 52.68, lng: -1.15,  delta: 1.0, aliases: ["uk", "england", "east midlands", "nottingham", "derby", "northampton", "loughborough"] },
  { key: "glasgow",      label: "Glasgow",        hint: "West Scotland & Paisley",            group: "United Kingdom", lat: 55.86, lng: -4.25,  delta: 0.6, aliases: ["uk", "scotland", "pollokshields", "paisley"] },
  { key: "edinburgh",    label: "Edinburgh",      hint: "East Scotland & Dundee",             group: "United Kingdom", lat: 55.95, lng: -3.19,  delta: 0.6, aliases: ["uk", "scotland", "leith", "dundee"] },
  { key: "liverpool",    label: "Liverpool",      hint: "Merseyside, Wirral & Preston",       group: "United Kingdom", lat: 53.41, lng: -2.96,  delta: 0.8, aliases: ["uk", "england", "merseyside", "wirral", "birkenhead", "chester", "preston"] },
  { key: "bristol",      label: "Bristol & Cardiff", hint: "Southwest England & South Wales", group: "United Kingdom", lat: 51.48, lng: -2.65,  delta: 1.0, aliases: ["uk", "england", "wales", "cardiff", "bath", "newport", "swindon"] },
  { key: "newcastle",    label: "Newcastle",      hint: "Tyneside, Sunderland & Teesside",    group: "United Kingdom", lat: 54.90, lng: -1.50,  delta: 0.8, aliases: ["uk", "england", "gateshead", "sunderland", "middlesbrough", "tyneside"] },
  // ── Singapore ──
  { key: "singapore",    label: "Singapore",      hint: "Little India, Orchard & island-wide", group: "Singapore", lat: 1.35, lng: 103.82, delta: 0.4, aliases: ["sg", "little india", "serangoon", "orchard", "katong", "tampines", "jurong", "woodlands"] },
];

const BY_KEY = new Map(REGIONS.map(r => [r.key, r]));

export function regionLabel(key: string): string {
  return key === ALL_REGION_KEY ? "All regions" : BY_KEY.get(key)?.label ?? key;
}

export function regionView(key: string): { lat: number; lng: number; delta: number } {
  return BY_KEY.get(key) ?? ALL_VIEW;
}

/** Derived lookup kept for backwards compatibility (`REGION_VIEW[key]`). */
export const REGION_VIEW: Record<string, { lat: number; lng: number; delta: number }> = {
  [ALL_REGION_KEY]: ALL_VIEW,
  ...Object.fromEntries(REGIONS.map(r => [r.key, { lat: r.lat, lng: r.lng, delta: r.delta }])),
};

/** Regions matching a free-text query, grouped for a SectionList. */
export function searchRegions(query: string): { title: RegionGroup; data: RegionDef[] }[] {
  const q = query.trim().toLowerCase();
  const matches = (r: RegionDef) =>
    !q ||
    r.label.toLowerCase().includes(q) ||
    r.key.includes(q) ||
    (r.hint?.toLowerCase().includes(q) ?? false) ||
    (r.aliases?.some(a => (q.length <= 2 ? a === q : a.includes(q))) ?? false);

  return REGION_GROUPS
    .map(title => ({ title, data: REGIONS.filter(r => r.group === title && matches(r)) }))
    .filter(s => s.data.length > 0);
}
