# BuffetFindr — CLAUDE.md

## Project overview

BuffetFindr finds Indian (and South Asian) buffet restaurants near users across 68 metros and regions in the US, Canada, the UK and Singapore: 50 in the US (DMV, Boston, NYC, Philadelphia, New Jersey, Chicago, Seattle, Los Angeles, Dallas, Houston, Miami, Atlanta, Bay Area, Phoenix, Columbus, Cincinnati, Cleveland, Austin, San Antonio, San Diego, Sacramento, Las Vegas, Detroit, Minneapolis–St. Paul, Denver, Tampa, Orlando, Charlotte, Raleigh–Durham, Indianapolis, Pittsburgh, Portland, St. Louis, Kansas City, Nashville, Salt Lake City, Connecticut, Milwaukee, Jacksonville, California's Central Valley, Upstate NY, New Orleans, Oklahoma City, Louisville, Memphis, Omaha, Tucson, Albuquerque, Birmingham AL, New Hampshire), 7 Canadian metros (Toronto / GTA, Vancouver, Calgary, Edmonton, Ottawa, Montreal, Winnipeg), 10 UK metros (London, Birmingham UK, Manchester, Leeds & Bradford, Leicester & East Midlands, Glasgow, Edinburgh, Liverpool, Bristol & Cardiff, Newcastle), and Singapore.

**Domains**: `buffetfindr.com` (primary), `indianbuffetfinder.com` (redirect/SEO)
**GitHub**: `github.com/arpan-ghosh/buffetfindr` (public)

### Components
| Directory | Purpose |
|---|---|
| `scraper/` | Python — Google Places API (New) scraper + Yelp enricher |
| `web/` | Next.js 15 web app — deployed on Vercel |
| `mobile/` | Expo (React Native) iOS app — submitted to App Store |
| `mcp/` | Node.js MCP plugin — exposes scraper tools to Claude |

---

## Credentials & IDs

| Item | Value |
|---|---|
| Google API keys | never commit — browser key: `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`; server key: `GOOGLE_PLACES_API_KEY` (Vercel env, `web/.env.local`, `scraper/.env`) |
| Vercel token (Full Account) | in project memory — do not commit |
| Apple Developer Team ID | `KAYFZW7626` |
| App Store Connect App ID | `6770199090` |
| Expo Project ID | `bbedaf8c-3d34-4e1f-81da-0de0f098f2aa` |
| Expo account | `arpanghosh95s-organization` |
| Bundle ID | `com.arpanghosh.buffetfindr` |

---

## Data pipeline

```
scraper/data/*.json  →  web/data/*.json  →  Neon DB (db:seed)  →  web + mobile API
```

1. Scraper writes to `scraper/data/{state}_raw.json` and `{state}_buffets.json`
2. Copy buffets to `web/data/` manually
3. `npm run db:seed` (in `web/`) upserts into Neon
4. Web app reads from Neon in production; from JSON files in local dev (auto-detected via `DATABASE_URL`)
5. Mobile app calls the live Vercel API directly

### Scraped regions (current)
| State | Restaurants | Buffets |
|---|---|---|
| Maryland (`MD`) | 200 | 66 |
| Virginia (`VA`) | 299 | 84 |
| DC | 59 | 10 |
| Massachusetts (`MA`) | 200 | 60 |
| New York (`NY`) | 478 | 54 |
| Pennsylvania (`PA`) | 197 | 29 |
| New Jersey (`NJ`) | 448 | 130 |
| Illinois (`IL`) | 303 | 71 |
| Washington (`WA`) | 246 | 46 |
| Los Angeles (`CA`) | 424 | 120 |
| Dallas (`TX`) | 346 | 83 |
| Houston (`TX`) | 249 | 63 |
| Miami (`FL`) | 106 | 22 |
| Atlanta (`GA`) | 205 | 58 |
| Bay Area (`CA`) | 602 | 131 |
| Phoenix (`AZ`) | 111 | 28 |
| Columbus (`OH`) | 83 | 26 |
| Cincinnati (`OH`/`KY`) | 86 | 19 |
| Cleveland (`OH`) | 58 | 16 |
| Austin (`TX`) | 136 | 19 |
| San Antonio (`TX`) | 45 | 9 |
| San Diego (`CA`) | 98 | 26 |
| Sacramento (`CA`) | 114 | 39 |
| Las Vegas (`NV`) | 54 | 20 |
| Detroit (`MI`) | 149 | 50 |
| Minneapolis–St. Paul (`MN`) | 76 | 25 |
| Denver (`CO`) | 135 | 41 |
| Tampa (`FL`) | 108 | 23 |
| Orlando (`FL`) | 95 | 30 |
| Charlotte (`NC`/`SC`) | 100 | 16 |
| Raleigh–Durham (`NC`) | 117 | 30 |
| Indianapolis (`IN`) | 80 | 27 |
| Pittsburgh (`PA`) | 56 | 21 |
| Portland (`OR`/`WA`) | 99 | 21 |
| St. Louis (`MO`/`IL`) | 66 | 13 |
| Kansas City (`MO`/`KS`) | 54 | 16 |
| Nashville (`TN`) | 58 | 26 |
| Salt Lake City (`UT`) | 78 | 25 |
| Connecticut (`CT`) | 118 | 31 |
| Milwaukee (`WI`) | 51 | 16 |
| Jacksonville (`FL`) | 32 | 6 |
| Central Valley (`CA`) | 189 | 32 |
| Upstate NY (`NY`) | 139 | 53 |
| New Orleans (`LA`) | 28 | 10 |
| Oklahoma City (`OK`) | 27 | 11 |
| Louisville (`KY`) | 36 | 13 |
| Memphis (`TN`) | 21 | 7 |
| Omaha (`NE`) | 39 | 6 |
| Tucson (`AZ`) | 14 | 6 |
| Albuquerque (`NM`) | 23 | 10 |
| Birmingham (`AL`) | 24 | 8 |
| Toronto / GTA (`ON`, Canada) | 699 | 111 |
| Vancouver (`BC`, Canada) | 336 | 52 |
| Calgary (`AB`, Canada) | 178 | 26 |
| Edmonton (`AB`, Canada) | 138 | 24 |
| Ottawa (`ON`, Canada) | 103 | 20 |
| Montreal (`QC`, Canada) | 173 | 21 |
| Winnipeg (`MB`, Canada) | 82 | 16 |
| London (`UK`) | 1412 | 220 |
| Birmingham, UK (`UK`) | 531 | 40 |
| Manchester (`UK`) | 424 | 42 |
| Leeds & Bradford (`UK`) | 453 | 46 |
| Leicester & East Midlands (`UK`) | 450 | 45 |
| Glasgow (`UK`) | 195 | 23 |
| Edinburgh (`UK`) | 183 | 21 |
| Liverpool (`UK`) | 204 | 15 |
| Bristol & Cardiff (`UK`) | 362 | 32 |
| Newcastle (`UK`) | 196 | 12 |
| New Hampshire (`NH`) | 33 | 7 |
| Singapore (`SG`) | 464 | 42 |
| **Total (committed snapshot, de-duplicated)** | | **2617** |

> Houston/Miami/Atlanta/Phoenix/Columbus/Cincinnati/Cleveland were upgraded from top-20 samples to full grid scrapes in Nov 2026 (merged with the top-20 pass; results >20 km from any grid point and non-South-Asian places dropped). Full-grid mode makes one search call per query (no pagination, max 20 results per query), so dense metros are likely under-covered. Bay Area (34 points), LA (35) and Dallas–Fort Worth (24) are also full grid scrapes; LA/Dallas were merged with their earlier top-20 pass (higher buffet score wins) because a grid scan records a place under whichever query found it first and so can miss the "found via Indian buffet" +20 bonus. Dallas/Houston share `state=TX` (split at lat 31.5°) and LA/Bay Area share `state=CA` (split at lat 36°), Columbus/Cincinnati/Cleveland share `state=OH` (split at lat 39.6° and 40.8°; Cincinnati also includes N. Kentucky, `state=KY`, taken from each address); the API, region pages and restaurant pages split them by latitude.
>
> In Dec 2026, paginated full-grid scrapes (up to 3 pages/query via `nextPageToken` + `--merge --skip-existing` + `_is_south_asian` + 20 km anchor filter) were completed for all 29 existing metros plus 20 newly added US metros, 7 Canadian metros (Toronto/GTA, Vancouver, Calgary, Edmonton, Ottawa, Montreal, Winnipeg), and 10 UK metros (London, Birmingham UK, Manchester, Leeds & Bradford, Leicester, Glasgow, Edinburgh, Liverpool, Bristol & Cardiff, Newcastle), growing the dataset from 1,017 to **2,568** unique buffets across **66 US, Canada & UK metros** (68 region files, 0 cross-file duplicates) and routing border places cleanly to their actual states/provinces/boxes. Metros sharing a state/province/country code are split by **bounding boxes** (lat and/or lng) defined once in `web/lib/regions.ts` (`REGION_DEFS`): TX = Dallas / Houston / Austin / San Antonio, CA = San Diego / LA / Central Valley / Bay Area / Sacramento, FL = Miami / Tampa / Orlando / Jacksonville, NC = Charlotte (+SC) / Raleigh, PA = Philly / Pittsburgh, NY = NYC / Upstate NY, WA/OR = Seattle / Portland, IL/MO/KS = Chicago / St. Louis / Kansas City, OH/KY = Louisville / Cincinnati / Columbus / Cleveland, TN = Memphis / Nashville, AZ = Tucson / Phoenix, ON = Toronto (`lng < -77.5`) / Ottawa (`lng >= -77.5`), AB = Calgary (`lat < 52.3`) / Edmonton (`lat >= 52.3`), and UK (`state="UK"`) partitioned across all 10 Great Britain metros with disjoint lat/lng boxes. Boxes within a state/country must not overlap.
>
> New Hampshire and Singapore were added after that, bringing the total to **2,617** buffets in **68 metros and regions** (70 region files). Singapore uses a 4 km search radius and drops places whose address is not in Singapore; see the optional per-region keys above `STATE_MAP` in `scraper/locations.py`.

### Adding a new region
1. Add location grid to `scraper/locations.py` → `STATE_MAP`
2. Run `python3 scraper/main.py --state <region>` (`--state` choices come from `STATE_MAP`; paid Google calls, so get approval first)
3. Copy output to `web/data/`
4. Add the region to the list in `web/scripts/seed.ts`
5. Add region to `web/lib/regions.ts` `REGION_DEFS` (states, data files, and bounding `boxes` if it shares a state with another metro); the API route, region page, restaurant page and sitemap all read it. Also add label/description/group to `web/lib/region-meta.ts` and `REGION_NAMES`/`REGION_LABELS` in `web/lib/seo.ts`. The web pickers derive from these
6. Add pan/zoom target to `web/components/RestaurantMap.tsx` `REGION_VIEW` (used by `/old`)
7. Add the region (key, label, group, map centre) to `mobile/lib/regions.ts` `REGIONS`; the picker and map views derive from it
8. Run `npm run db:seed -- <region>`, then deploy
9. Update the counts here and in `README.md`

> **Note**: `db:seed` now also updates the `state` field on conflict, so re-scraping a region with a corrected state abbreviation will fix the DB.
> **Note**: NJ restaurants that appeared in the NY scrape get corrected to `state=NJ` because seed runs NY before NJ.

---

## Scraper

### Running
```bash
cd scraper
python3 main.py --state maryland
# valid states: maryland / virginia / dc / massachusetts / new_york /
#               philadelphia / new_jersey / illinois / washington /
#               los_angeles / dallas / houston / miami / atlanta / bay_area / phoenix / columbus / cincinnati / cleveland /
#               austin / san_antonio / san_diego / sacramento / las_vegas / detroit /
#               minneapolis / denver / tampa / orlando / charlotte / raleigh /
#               indianapolis / pittsburgh / portland / st_louis / kansas_city / nashville / salt_lake_city / connecticut /
#               milwaukee / jacksonville / central_valley / upstate_ny / new_orleans / oklahoma_city /
#               louisville / memphis / omaha / tucson / albuquerque / birmingham / new_hampshire /
#               toronto / vancouver / calgary / edmonton / ottawa / montreal / winnipeg /
#               london / birmingham_uk / manchester / leeds / leicester / glasgow / edinburgh / liverpool / bristol / newcastle /
#               singapore / all
```

### Top-N metro scan (new cities, cheap)
Candidates farther than 20 km from every anchor are dropped (Google's `locationBias` is only a hint), and `state` is read from each address.
```bash
python3 main.py --state houston --top 20   # search-only, rank by prominence, details+scoring for top 20
```
Then `cp data/{m}_raw.json ../web/data/{m}_all.json && cp data/{m}_buffets.json ../web/data/`, and `cd web && npm run db:seed -- {m}` (seed accepts state names to limit what it upserts).

### Pipeline script (multi-state)
```bash
cd scraper
bash pipeline.sh massachusetts new_york   # scrapes, copies to web/data/, seeds, commits, pushes
```

### Scoring rubric
| Signal | Points |
|---|---|
| "buffet" in restaurant name | +50 |
| 3+ reviews mention buffet | +40 |
| 2 reviews mention buffet | +25 |
| 1 review mentions buffet | +15 |
| Website mentions buffet | +30 |
| Found via "Indian buffet" search query | +20 |
| Buffet in Google editorial summary | +15 |
| Negative buffet signal | −20 |

**Threshold**: score ≥ 30 = included · score ≥ 60 = HIGH confidence

### Re-processing without API calls
```bash
python reprocess.py --state maryland   # regenerates buffets from existing raw data
```
Use after editing `known_buffets_override.json`.

### Manual override format (`scraper/known_buffets_override.json`)
```json
[{ "place_id": "ChIJ...", "name": "...", "address": "...", "state": "MD", "notes": "..." }]
```

### Cuisine scope
**Include**: Indian, Nepali, Bangladeshi, Pakistani, Sri Lankan (all South Asian)
**Exclude**: Central Asian (Uyghur), Chinese, Thai, Japanese, etc.

---

## Web app

### Dev
```bash
cd web && npm run dev   # NEVER run `npm run build` locally — corrupts dev cache
```

Runs on port 3000 (or 3001 if taken). If you see 500 errors after accidental `npm run build`, delete `.next/` and restart.

### Environment (`web/.env.local`)
```
DATABASE_URL=postgresql://...          # Neon (auto-injected by Vercel Marketplace)
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=AIza...  # browser: Maps JavaScript API only, restricted to our domains
GOOGLE_PLACES_API_KEY=AIza...            # server only: Places API (New)
```

### API parameters (`/api/restaurants`)
Legacy requests (`state`, `limit`, `min_score`, `confidence`, `search`, `buffets_only`) return exactly what they always did — shipped iOS apps rely on that; `limit` is floored at 1000. Opt-in params: `bbox=minLng,minLat,maxLng,maxLat`, `fields=lite` (14 keys per row, one photo ref), and `place_id=` (one full row). List responses are CDN-cached 30 days (the owner's choice, Dec 2026) and tagged `restaurants`: admin changes purge the tag, every deployment starts a fresh cache, and **after `db:seed` you must redeploy** to show the new rows.

### Neon limits and fallback
The DB is Neon via the Vercel Marketplace, on a paid plan since Dec 2026 (it was on the Free plan, which suspends the DB with HTTP 402 when monthly transfer or compute runs out). Transfer can grow quickly from uncached ~4 MB "All" queries and heavy testing. If the DB fails, `/api/restaurants`, `/buffets/[region]`, `/restaurant/[id]` and the sitemap serve the committed `web/data/*_buffets.json` snapshot (API marks it `x-data-source: files`; no schedule data, feedback/submissions/analyze-schedule fail). Keep `web/data` committed and current. Avoid bulk test traffic against production; check usage in the Neon console (Vercel → Storage → Neon → Open in Neon).

### Database
```bash
npm run db:generate   # generate Drizzle migration from schema change
npm run db:migrate    # apply migrations to Neon
npm run db:seed       # upsert all web/data/*.json into Neon
```

### Admin dashboard (`/admin`)
Tabs: Overview, Inbox (form messages), Listings, Feedback (votes), Traffic, Suggested (submissions). Works on both domains; each has its own login cookie.

- **Login**: `ADMIN_USERNAME` + `ADMIN_PASSWORD_HASH` (`npm run admin:password` makes the hash; redeploy after setting them). Once both are valid, `ADMIN_SECRET` stops working. Sessions last 7 days, signed with a key made from those two values, so a new password signs everyone out. 5 tries per address per 15 minutes (`admin_login_attempts`).
- **Every admin route** must start with `withAdmin` (`lib/admin-api.ts`) or `checkAdminRequest`; both also block changes from other sites. `/admin` is noindex and deliberately not in `robots.txt`, the sitemap or any public page.
- **Messages**: `/api/contact` saves to the private `contact_messages` table first, then tries Resend. No public route may read it.
- **Traffic**: `lib/record-event.ts` sends one beacon per visit to `/api/events`, which adds to `analytics_daily` (totals per day, US Eastern). Never store an IP, user agent, cookie, ID or location. Counting something new means updating `app/privacy/page.tsx` in the same deploy.
- **Not counting ourselves**: signing in sets the `bf_internal` cookie (`lib/internal.ts`, one year, kept after sign-out). Browsers with it send no visits, clicks or searches, and their votes are not saved. It is per browser and per domain; the iOS app has no equivalent.
- **Votes** (`lib/votes.ts`): changing or undoing a vote takes the previous one back. Rows from before Dec 22, 2026 include repeat taps.
- **Search words** go to `search_terms_daily` only if `safeQuery` (`lib/site-events.ts`) allows them, are shown from 3 searches up, and are deleted after 90 days: with every saved visit, and daily by `/api/cron/retention` (`web/vercel.json`).

### Correcting a listing (owner corrections)
`/admin` → **Listings** tab → search by name, city or place_id → edit → Save. The site refreshes right away. Tick "The restaurant confirmed these buffet days and hours" only when it did: that sets `owner_confirmed_at`, and the exact days and hours are public only while it is set.

- **Locks**: every corrected field is added to `restaurants.owner_locked`, and confirming also locks the buffet fields and `is_buffet`. `db:seed`, `/api/analyze-schedule`, `analyze:backfill` and `analyze:dmv` keep locked values; `is_buffet` also protects score and confidence. Any new script that writes to `restaurants` must respect locks. Unlock a field by tapping its lock.
- **`restaurants` is public** (the API returns whole rows, minus `owner_locked`). Price, contact details and notes go only in the private `restaurant_corrections` table, which is also the log of old and new values. No public route may read it.
- **Code**: rules in `web/lib/corrections.ts`, the one-statement save and log in `web/lib/save-correction.ts`, `PATCH /api/admin` (`edit_restaurant`), `GET /api/admin/listings`. `npm test` (in `web/`) covers the rules.
- "Open Now" is worked out from the `hours` text, not `hours_periods`; the edit form writes both.
- Changing an address does not move the map pin (`lat`/`lng`) or change `state`.
- During a database outage the site serves the `web/data` files, which don't contain corrections.

### Sponsored spots
`/admin` → Listings → open a restaurant → **Start free 60-day spot**. It ends by itself; **End now** stops it early. The Listings tab shows every spot with its views and clicks.

- Rows live in the private `sponsorships` table, never in `restaurants` (which is public and cached 30 days). `/api/sponsored` gives the running ones; admin changes purge its tag, and the browser checks `ends_at`, so a spot ends on time without a purge.
- `lib/sponsored.ts` moves a sponsor to the top of a list it is already in: up to 3 per metro, taking turns daily, always labeled "Sponsored", never past a filter and never while searching. On the "All" map it needs to be zoomed in to about one metro. It must not touch scores, votes or Verified (`/for-restaurants` promises that).
- Website only: the iOS app doesn't show spots.

### Deployment
The Vercel project's **Root Directory is `web`**, so `git push` to `main` auto-builds and deploys the *committed* tree. Commit before you expect something to ship.

```bash
# from the REPO ROOT (not web/ — the CLI would look for web/web)
vercel --prod   # deploys the current working tree, no token needed (auth stored locally)
```
Check results with `vercel ls`; a failed Git build shows as `Error` there with the cause in `vercel inspect <url> --logs`.

### Region filters (UI → API mapping)
| Filter label | States queried |
|---|---|
| All | All 68 metros and regions (35 US states + DC, 5 Canadian provinces, UK, SG) |
| DMV | MD, VA, DC |
| Boston | MA |
| NYC | NY |
| Philly | PA |
| NJ | NJ |
| Chicago | IL |
| Seattle | WA |
| LA | CA (33.4 ≤ lat < 36) |
| Dallas | TX (lat ≥ 31.5) |
| Houston | TX (lat < 31.5, lng ≥ −96.5) |
| Miami | FL (lat < 27.2) |
| Atlanta | GA |
| Bay Area | CA (lat ≥ 36, excluding the Sacramento box) |
| Phoenix | AZ |
| Columbus | OH (39.6 ≤ lat < 40.8) |
| Cleveland | OH (lat ≥ 40.8) |
| Cincinnati | OH (lat < 39.6) + KY |
| Austin (`austin`) | TX (29.85 ≤ lat < 31.5, lng < −96.5) |
| San Antonio (`sanantonio`) | TX (lat < 29.85, lng < −96.5) |
| San Diego (`sandiego`) | CA (lat < 33.4) |
| Sacramento (`sacramento`) | CA (lat ≥ 38.2, lng ≥ −121.9) |
| Las Vegas (`lasvegas`) | NV |
| Detroit (`detroit`) | MI |
| Twin Cities (`minneapolis`) | MN |
| Denver (`denver`) | CO |
| Tampa (`tampa`) | FL (lat ≥ 27.2, lng < −81.85) |
| Orlando (`orlando`) | FL (lat ≥ 27.2, lng ≥ −81.85) |
| Charlotte (`charlotte`) | NC + SC (lng < −80.0) |
| Raleigh (`raleigh`) | NC (lng ≥ −80.0) |
| Indianapolis (`indianapolis`) | IN |
| Pittsburgh (`pittsburgh`) | PA (lng < −77.5) |
| Portland (`portland`) | OR + WA (lat < 46.5) |
| St. Louis (`stlouis`) | MO + IL (lat < 40.0, lng ≥ −92.5) |
| Kansas City (`kansascity`) | MO + KS (lng < −92.5) |
| Nashville (`nashville`) | TN |
| Salt Lake City (`saltlakecity`) | UT |
| Connecticut (`ct`) | CT |
| Milwaukee (`milwaukee`) | WI |
| Jacksonville (`jacksonville`) | FL (lat ≥ 29.4) |
| Central Valley (`centralvalley`) | CA (35.0 ≤ lat < 36.0, or 36.0 ≤ lat < 38.2 & lng ≥ −121.45) |
| Upstate NY (`upstateny`) | NY (lat ≥ 41.8) |
| New Orleans (`neworleans`) | LA |
| Oklahoma City (`oklahomacity`) | OK |
| Louisville (`louisville`) | KY (lat < 38.6) |
| Memphis (`memphis`) | TN (lng < −88.5) |
| Omaha (`omaha`) | NE |
| Tucson (`tucson`) | AZ (lat < 32.8) |
| Albuquerque (`albuquerque`) | NM |
| Birmingham (`birmingham`) | AL |
| New Hampshire (`nh`) | NH |
| Toronto (`toronto`) / Ottawa (`ottawa`) | ON (split at lng −77.5) |
| Calgary (`calgary`) / Edmonton (`edmonton`) | AB (split at lat 52.3) |
| Vancouver (`vancouver`) | BC |
| Montreal (`montreal`) | QC |
| Winnipeg (`winnipeg`) | MB |
| UK: `london`, `birminghamuk`, `manchester`, `leeds`, `leicester`, `glasgow`, `edinburgh`, `liverpool`, `bristol`, `newcastle` | UK (boxes in `lib/regions.ts`) |
| Singapore (`singapore`) | SG |

### Key files
| File | Purpose |
|---|---|
| `app/(main)/` | The current design: `/`, `/buffets/[region]`, `/restaurant/[id]`, `/for-restaurants`; styled by `v2.css`, parts in `components/v2/` |
| `app/old/` | The previous design, kept at `/old` (noindex): map + list home, metro, restaurant and owner pages |
| `lib/seo.ts` | Titles, descriptions, link previews and structured data shared by both designs |
| `app/api/restaurants/route.ts` | GET restaurants — Neon in prod, JSON files in dev |
| `lib/regions.ts` | Region → states / data files / bounding boxes; `inRegion`, `regionFor` |
| `app/api/feedback/route.ts` | Thumbs up/down votes |
| `app/api/submissions/route.ts` | User-submitted restaurants |
| `app/privacy/page.tsx` | Privacy policy at `/privacy` |
| `components/RestaurantMap.tsx` | Google Maps with 🍛 pins, pans on region change |
| `components/RestaurantDetail.tsx` | Right-side detail panel |
| `app/api/chat/route.ts` | Chat: checks, rate limits, streaming (see "Chat") |
| `lib/chat/` | Chat logic: `answer.ts` (flow), `azure.ts` (model), `store.ts` (SQL), `website.ts` (reader) |
| `components/RestaurantChat.tsx` | "Ask about this place" box |
| `components/v2/AskDock.tsx` | The chat button and panel on every page of the current design; styled in `app/(main)/v2.css` |
| `components/FilterBar.tsx` | Filter bar of the previous design (`/old`) |
| `components/FeedbackButtons.tsx` | Thumbs up/down with vote counts |
| `components/SubmitRestaurantModal.tsx` | User submission form |
| `db/schema.ts` | Drizzle schema: restaurants, restaurant_feedback, restaurant_submissions, restaurant_corrections (private) |
| `db/SCHEMA.sql` | Human-readable schema reference with annotations |
| `scripts/seed.ts` | Loads web/data/*.json → Neon (upserts; also updates `state` on conflict; keeps fields in `owner_locked`) |
| `components/AdminListings.tsx` | Admin "Listings" tab: search and correct a listing |
| `app/api/photo/route.ts` | Proxies Google Places photos — key stays server-side |

### Color theme (Indian palette)
| Token | Value | Usage |
|---|---|---|
| `--orange` / `brand-500` | `#C94A1F` | Burnt tandoor orange — primary CTA |
| `brand-600` | `#A83A14` | Hover states |
| `--gold` / `gold-500` | `#D4891A` | Curry/saffron gold — secondary |
| `--bg` | `#FFF8F2` | Warm parchment background |
| `--text` | `#1C0A00` | Very dark warm brown |
| `--muted` | `#8C6B55` | Warm taupe |
| `--border` | `#EDE0D4` | Warm sand border |

---

## Photo proxy (`web/app/api/photo/route.ts`)

Restaurant photos are served through `/api/photo?ref=<photo_resource_name>&w=<width>` so the Google API key never appears in client-side requests.

**How it works**: The `ref` is the Google Places photo resource name (e.g. `places/ChIJ.../photos/Ab43m-...`). The proxy fetches:
```
GET https://places.googleapis.com/v1/{ref}/media?maxWidthPx={w}&key={SERVER_KEY}
```
Google returns a **302 redirect** to `lh3.googleusercontent.com`. Node's `fetch()` follows it automatically and the proxy streams back the `image/jpeg`.

**Critical pitfall — `skipHttpRedirect=true`**: Adding this param to the Google URL does NOT return the image binary. It returns `200 application/json` with `{ name, photoUri }`. If you pass that JSON through as `image/jpeg` every photo breaks silently. **Never use `skipHttpRedirect=true`.**

**Caching**: images and redirects to saved copies are cached 30 days (browser and CDN); errors and non-images are always `no-store`. Never cache an error: a cached broken response once outlived its fix.

**Saved on first view**: photos other than the saved first one are copied to the `thumbnails` bucket when first requested, if `PHOTO_STORE_KEY_ID` and `PHOTO_STORE_SECRET` (the storage keys; `AWS_*` names are reserved on Vercel) are set in Vercel. See `web/lib/photo-store.ts`. Saved copies do not expire.

**Width conventions**:
| Context | Width |
|---|---|
| RestaurantCard compact (carousel) | 420 |
| RestaurantCard list thumbnail | 200 |
| RestaurantDetail hero / strip | 800 |

---

## Caching

Pages (`revalidate = 2592000`), the restaurant list, photos and reviews are kept 30 days. Anything time-dependent on a cached page must be computed in the browser (`components/LiveHours.tsx`). Votes (`/api/feedback`) and admin routes are not cached.

Dynamic page routes need `generateStaticParams` (returning `[]`), or Next renders them on every visit and `revalidate` does nothing. A page that falls back to the JSON snapshot calls `keepBriefly()` (`lib/cache.ts`) so it is kept 1 minute, not 30 days.

---

## Saved thumbnails (`web/scripts/cache-thumbnails.mjs`)

`npm run thumbs` (Node 22) shows what is left and sends nothing to Google; `npm run thumbs -- --max N` downloads up to N first photos into the public `thumbnails` bucket (Neon Object Storage, declared in `web/neon.ts`) and lists them in `web/data/thumbs.json`. `next.config.ts` rewrites `/thumbs/:file` to the bucket so Vercel's CDN caches it. `/api/photo` redirects to a saved copy (photo index 0) before calling Google, for web and iOS alike. Images are not committed to git; commit `thumbs.json` after a download so the site uses them. Google's terms do not allow storing photos; the owner chose to accept that risk (Dec 2026). Never run the download without the owner's approval.

---

## Chat ("Ask about this place")

**Off** unless `NEXT_PUBLIC_CHAT_ENABLED=1` (UI) and `DATABASE_URL` plus the four `CHAT_AZURE_*` settings (API) are set. It is web only.

**How a question is answered** (`lib/chat/answer.ts`): a saved answer, else the listing plus `restaurant_facts`; only if the model says that is not enough, the restaurant's own website is read (or a search provider, none is configured), saved for 14 days, and the model is asked again. Opening a restaurant reads its website ahead of time.

**Data rule:** the chat tables hold only `place_id` from Google. Never write Google Places content (name, address, hours, rating, reviews) into them. For the same reason only answers written from web text alone are cached. A search provider must set `keepDays` to what its terms allow (Bing/Web IQ: 0).

**Model:** Azure (Microsoft Foundry), `gpt-oss-120b`, or `gpt-6-luna` by changing the deployment. Signed in by exchanging the Vercel OIDC token for a managed identity's token: no key or secret. Never give the site an admin service principal. The provider is one function (`lib/chat/model.ts`); an Amazon Bedrock one is in the git history.

**Caps** (counted in Postgres before each paid step; if counting fails nothing is spent; env var, 0 = off):

| Setting | Default |
|---|---|
| `CHAT_DAILY_CALLS` / `CHAT_MONTHLY_CALLS` | 200 / 3000 model calls |
| `CHAT_DAILY_SITE_READS` / `CHAT_MONTHLY_SITE_READS` | 200 / 3000 |
| `CHAT_DAILY_SEARCHES` / `CHAT_MONTHLY_SEARCHES` | 30 / 500 |
| `CHAT_VISITOR_DAILY_QUESTIONS` / `CHAT_VISITOR_DAILY_WARMS` | 30 / 60 |

Also 700 output tokens per call, and the deployment's tokens-per-minute capacity in `infra/chat/main.bicep`. Budgets do not work on Azure sponsorship subscriptions, which become pay-as-you-go when the credits end; the metric alerts do work.

**Live setup** (2026-12-25): the Azure resources from `infra/chat/deploy.sh` are in resource group `buffetfindr-chat` (account `buffetfindr-chat-c0777f`, model `gpt-oss-120b`, cost alerts to engineering@communityai.tech). The tables come from `drizzle/0005_chat.sql` (`npm run db:migrate`). The chat shows only when `NEXT_PUBLIC_CHAT_ENABLED=1` in Vercel Production, next to the four `CHAT_AZURE_*` values; to switch it off, remove that variable and redeploy.

**Tests:** `npm test` (no network). The SQL and API tests also need a throwaway Postgres on 127.0.0.1 that lets user `test` in: `CHAT_TEST_PG_PORT=<port> npm test`.

---

## Mobile app (iOS)

### Dev
```bash
cd mobile
npx expo run:ios         # builds native app + installs on simulator (~10 min first time)
# Press 'r' in Metro to hot-reload JS changes
# Native module changes (new packages) require full expo run:ios rebuild
```

> **Note**: `npm install` in `mobile/` requires `--legacy-peer-deps` due to react@19.1.0 vs react-dom@19.2.6 peer conflict. The `.npmrc` file handles this automatically.

### Key files
| File | Purpose |
|---|---|
| `app/_layout.tsx` | Expo Router root layout |
| `app/index.tsx` | Home: full-screen map + list overlay, floating header, bottom tab bar, zoom buttons |
| `app/restaurant/[id].tsx` | Restaurant detail modal |
| `app/submit.tsx` | Submit a buffet form |
| `components/RestaurantCard.tsx` | Horizontal restaurant card for list view |
| `lib/api.ts` | Fetches from live Vercel API; defines `REGION_VIEW` for map pan targets |
| `assets/icon.png` | App icon (1024×1024, Indian thali image) |
| `app.json` | Expo config — bundle ID, plugins, EAS project ID |
| `eas.json` | EAS Build profiles + App Store submit config |
| `.npmrc` | `legacy-peer-deps=true` for EAS build compatibility |

### App Store submission
```bash
cd mobile

# Build production .ipa on Expo cloud (~15-20 min)
npx eas-cli@latest build --platform ios --profile production --auto-submit

# Or submit a specific finished build manually
npx eas-cli@latest submit --platform ios --id <build-id>

# Check build status
npx eas-cli@latest build:list --platform ios --limit 5
```

EAS auto-creates provisioning profiles and signing certs using the App Store Connect API Key (`XB58UNGHLW`) stored on Expo's servers.

### App info
- **App name**: BuffetFindr
- **Bundle ID**: `com.arpanghosh.buffetfindr`
- **Apple Team ID**: `KAYFZW7626`
- **ASC App ID**: `6770199090`
- **Privacy policy URL**: `https://www.buffetfindr.com/privacy`
- **Category**: Food & Drink
- **Price**: Free (ads planned via AdMob in future)

### Mobile API base URL
`mobile/lib/api.ts` uses `https://www.buffetfindr.com` as `BASE`. Custom domain is live and propagated.

---

## MCP plugin

```bash
# Tools available via /scrape, /review-results, /review-submissions
cd mcp && node server.js    # starts MCP server (Claude Code auto-starts via .claude/settings.json)
```

Tools: `scrape_buffets`, `get_buffet_results`, `check_scrape_status`

---

## Adding a missed restaurant (full workflow)

1. Find `place_id` in `scraper/data/{state}_raw.json`
2. Add to `scraper/known_buffets_override.json`
3. `python scraper/reprocess.py --state {state}`
4. `cp scraper/data/{state}_buffets.json web/data/`
5. `cd web && export $(cat .env.local | xargs) && npm run db:seed`
6. Change is live immediately (API reads from Neon on every request)

---

## Known issues / decisions

- **Cross-state duplicates**: Border restaurants appear in multiple raw files; `place_id` deduplication in the API prevents double-display. Seed runs states in order — later states overwrite `state` field, so NJ restaurants found in the NY scrape get corrected when NJ is seeded afterward.
- **Uyghur exclusion**: `scraper/main.py` has a name-based blocklist for non-South-Asian cuisines.
- **Weekend-only buffets score low**: Sunday-only buffets get few review mentions → score 15–25 (below 30 threshold). Add to override file.
- **Verified overrides**: The Mint Room (Ellicott City MD, `ChIJcaSB9fEhyIkR_s8lKKOY6rw`) and Biryani Joint (Burtonsville MD) are in `known_buffets_override.json`.
- **React peer dep conflict**: `react@19.1.0` vs `react-dom@19.2.6` — resolved via `.npmrc` `legacy-peer-deps=true`.
- **Git builds failed until Oct 2026**: the project Root Directory was `.` while the app lives in `web/`, so every Git-triggered build errored (`Couldn't find any pages or app directory`) while `cd web && vercel --prod` worked. Root Directory is now `web`; deploy the CLI from the repo root.
- **Photo proxy caching**: successful images are cached 30 days, errors `no-store`. Keep errors uncached.
- **`npm run build` in web/**: NEVER run locally. Corrupts dev server cache. Delete `.next/` + restart if accidentally run.

---

## Planned features (backlog)

- [ ] Yelp enrichment (blocked: Yelp returns 403 to scrapers; needs Playwright headless browser)
- [ ] Google/Apple Sign In via Clerk (Vercel Marketplace) — sync "Been Here" across devices
- [ ] AdMob ads (free app monetization) — requires `react-native-google-mobile-ads` + ATT consent
- [ ] Android app (Google Play) — Expo already configured for Android, just needs Play Console setup
- [x] Expand to 68 metros and regions in the US, Canada, the UK and Singapore (2,617 unique buffets)
- [x] Admin dashboard (`/admin`)
- [ ] Weekly email digest of new buffets
