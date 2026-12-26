<img src="mobile/assets/icon.png" width="80" alt="BuffetFindr icon" style="border-radius:18px" />

# BuffetFindr

**The only app that finds every Indian buffet near you.**

BuffetFindr is a free web app and iOS app that maps Indian (and South Asian) buffet restaurants across 68 metros and regions in the US, Canada, the UK and Singapore. No more Googling — every verified buffet in one place, with hours, ratings, photos, directions, and community confirmation.

🌐 **Web**: [buffetfindr.com](https://www.buffetfindr.com)  
📱 **iOS**: [App Store](https://apps.apple.com/nz/app/buffetfindr/id6770199090)  
🔒 **Privacy**: [buffetfindr.com/privacy](https://www.buffetfindr.com/privacy)

---

## Screenshots

### iOS App

<table>
  <tr>
    <td align="center"><b>Map View</b></td>
    <td align="center"><b>List View</b></td>
    <td align="center"><b>Restaurant Detail</b></td>
  </tr>
  <tr>
    <td><img src="screenshots/mobile/map-view.png" width="220" alt="Map View" /></td>
    <td><img src="screenshots/mobile/list-view.png" width="220" alt="List View" /></td>
    <td><img src="screenshots/mobile/restaurant-detail.png" width="220" alt="Restaurant Detail" /></td>
  </tr>
</table>

### Web App

<table>
  <tr>
    <td align="center"><b>Home</b></td>
    <td align="center"><b>List + Map</b></td>
  </tr>
  <tr>
    <td><img src="screenshots/web/home.png" width="420" alt="Home page asking whether the buffet is on today, with a photo for each weekday" /></td>
    <td><img src="screenshots/web/map-view.png" width="420" alt="List of DC-area buffets beside a map, with the number running each day" /></td>
  </tr>
  <tr>
    <td align="center"><b>Restaurant</b></td>
    <td align="center"><b>Suggest a Buffet</b></td>
  </tr>
  <tr>
    <td><img src="screenshots/web/map-detail.png" width="420" alt="A restaurant panel showing buffet days and opening hours" /></td>
    <td><img src="screenshots/web/submit-modal.png" width="420" alt="The form for suggesting a buffet" /></td>
  </tr>
</table>

---

## What BuffetFindr Does

Indian buffets are notoriously hard to find online. They don't show up reliably in search, Yelp results are inconsistent, and Google Maps doesn't let you filter by "has buffet." BuffetFindr solves this by:

1. **Scraping Google Places** for every Indian restaurant in a metro area
2. **Scoring each one** for buffet likelihood using reviews, website content, and search signals
3. **Surfacing them on a map and list** — filterable by metro, buffet day, confidence, and search
4. **Letting the community verify** — thumbs up/down on each listing to confirm accuracy
5. **Accepting user submissions** — know a buffet we missed? Submit it for review

### Who It's For

- **Desi diaspora** who grew up on buffets and want to find them easily in a new city
- **Indian food lovers** who want an affordable, high-quality lunch
- **Families** looking for a place where everyone can eat for a flat price
- **Anyone new to a city** who wants to know where the nearest Indian buffet is

---

## Features

### 🗺️ Map and list
- Pick a metro, use **Near me**, or search by city, suburb or restaurant name
- Map and list side by side on a computer, one tap apart on a phone
- See which buffets run on each day of the week, where the days are known
- Move the map and tap **Search this area**

### 🔍 Filters and sorting
| Filter | What it does |
|---|---|
| **Day of the week** | Buffets known to run that day |
| **Open now** | Restaurants open at this moment |
| **When the buffet runs** | Daily, weekends only, or weekdays only |
| **How sure we are** | Verified (strong evidence) or Likely (some evidence) |
| **Only places I've been** | Your own list, saved in your browser |
| **Include ended buffets** | Also show buffets that have reportedly stopped |

Sort by what's on now, nearest, top rated, most reviewed, or best evidence.

### 🍽️ Restaurant page
- Photos, rating, opening hours, and Google reviews
- Directions, Call, and Website buttons
- Buffet days, and why we think there is a buffet
- Exact buffet hours when the restaurant has confirmed them
- **Community votes** on whether the buffet information is right
- **Ask about this place**: an AI chat that answers from the listing and the restaurant's own website (web only)

### ➕ Suggest a buffet
Know a buffet we don't have? Use **Suggest a buffet** on the web or **Submit** in the iOS app. Suggestions are reviewed before going live.

### 🏪 For restaurants
Owners can send corrections from [buffetfindr.com/for-restaurants](https://www.buffetfindr.com/for-restaurants).

The iOS app has the map, list, metro picker, Verified / Likely and buffet-day filters, votes, and a "Have you visited?" tracker.

---

## Coverage

**2,617 buffets in 68 metros and regions**, as of December 2026.

| Area | Buffets | Metros and regions |
|---|---|---|
| **US Northeast** | 545 | DMV 160 · New Jersey 130 · Boston 60 · NYC 54 · Upstate NY 53 · Connecticut 31 · Philadelphia 29 · Pittsburgh 21 · New Hampshire 7 |
| **US Midwest** | 285 | Chicago 71 · Detroit 50 · Indianapolis 27 · Columbus 26 · Twin Cities 25 · Cincinnati 19 · Cleveland 16 · Milwaukee 16 · Kansas City 16 · St. Louis 13 · Omaha 6 |
| **US South** | 434 | Dallas 83 · Houston 63 · Atlanta 58 · Orlando 30 · Raleigh–Durham 30 · Nashville 26 · Tampa 23 · Miami 22 · Austin 19 · Charlotte 16 · Louisville 13 · Oklahoma City 11 · New Orleans 10 · San Antonio 9 · Birmingham, AL 8 · Memphis 7 · Jacksonville 6 |
| **US West** | 545 | Bay Area 131 · Los Angeles 120 · Seattle 46 · Denver 41 · Sacramento 39 · Central Valley 32 · Phoenix 28 · San Diego 26 · Salt Lake City 25 · Portland 21 · Las Vegas 20 · Albuquerque 10 · Tucson 6 |
| **Canada** | 270 | Toronto 111 · Vancouver 52 · Calgary 26 · Edmonton 24 · Montreal 21 · Ottawa 20 · Winnipeg 16 |
| **United Kingdom** | 496 | London 220 · Leeds & Bradford 46 · Leicester 45 · Manchester 42 · Birmingham 40 · Bristol & Cardiff 32 · Glasgow 23 · Edinburgh 21 · Liverpool 15 · Newcastle 12 |
| **Singapore** | 42 | Island-wide |

Restaurants scored 30+ on a buffet confidence rubric (0–100) based on Google Places reviews, website content, and search query matching.

---

## Technical Architecture

### Stack

| Layer | Technology |
|---|---|
| **Web frontend** | Next.js 15 (App Router), Tailwind CSS, Framer Motion |
| **Mobile app** | Expo 54 / React Native 0.81, Expo Router |
| **Maps** | Google Maps JS API (web), react-native-maps (mobile) |
| **Database** | Neon PostgreSQL (serverless, Vercel Marketplace) |
| **ORM** | Drizzle ORM |
| **AI chat** | gpt-oss-120b on Azure (Microsoft Foundry) |
| **Deployment** | Vercel (web + API) |
| **CI/CD** | GitHub → Vercel (auto-deploy on push to `main`) |
| **Mobile builds** | Expo EAS Build + EAS Submit |

### Repository Structure

```
buffetfindr/
├── scraper/          Python data pipeline
│   ├── main.py       Google Places API scraper (Places API New)
│   ├── scorer.py     Buffet likelihood scoring engine
│   ├── locations.py  Coordinate grids per metro area
│   ├── reprocess.py  Re-score without hitting the API
│   ├── pipeline.sh   End-to-end scrape → seed → deploy script
│   └── known_buffets_override.json  Manually verified restaurants
│
├── web/              Next.js 15 web app
│   ├── app/          App Router pages & API routes
│   ├── components/   React components
│   ├── lib/          Regions, chat, votes, SEO and other shared code
│   ├── db/           Drizzle schema
│   ├── scripts/      Seed and maintenance scripts
│   └── data/         Scraped JSON files (source of truth for seeding)
│
├── mobile/           Expo React Native iOS/Android app
│   ├── app/          Expo Router screens
│   ├── components/   React Native components
│   ├── lib/api.ts    Fetches from live Vercel API
│   └── eas.json      EAS Build + App Store config
│
├── infra/chat/       Azure setup for the AI chat
│
├── mcp/              Claude Code MCP plugin
│   └── server.js     Exposes scraper tools to Claude
│
└── screenshots/      App screenshots for README
```

### How the Scraper Works

The scraper runs a grid search across each metro area using **Google Places API (New)**:

1. **Text Search** — queries `"Indian restaurant"`, `"Indian buffet"`, `"Indian Sunday buffet"` and `"Indian weekend buffet"` around each grid point (12 km by default)
2. **Place Details** — fetches reviews, hours, photos, website for each result
3. **Website Scraping** — checks the restaurant's own website for buffet keywords (BeautifulSoup)
4. **Scoring** — assigns a 0–100 buffet confidence score:

| Signal | Points |
|---|---|
| "buffet" in restaurant name | +50 |
| 3+ Google reviews mention buffet | +40 |
| 2 reviews mention buffet | +25 |
| 1 review mentions buffet | +15 |
| Restaurant website mentions buffet | +30 |
| Found via "Indian buffet" search query | +20 |
| Google editorial summary mentions buffet | +15 |
| Negative signals ("no longer has buffet") | −20 |

5. **Deduplication** — by `place_id` across overlapping search circles
6. **Output** — `{state}_raw.json` (all restaurants) + `{state}_buffets.json` (score ≥ 30)

### How the AI Chat Works

When a visitor asks about a restaurant, the server gives the model the listing plus any saved text from the restaurant's own website. The model never browses. If that isn't enough, it replies `NEED_LOOKUP`; the server then reads the website and asks once more.

<img src="screenshots/web/chat-architecture.png" width="900" alt="Flowchart of a chat question: the browser sends it to the /api/chat Vercel function, which checks and counts the request, reads the listing, saved answers and website text from Neon, asks gpt-oss-120b on Azure, reads the restaurant's website and asks again only if needed, then streams the answer back" />

Opening a restaurant reads its website ahead of time, so one model call is often enough. Every model call and website read is counted against daily and monthly caps before it runs. The code is in [`web/lib/chat/`](web/lib/chat/).

### Database Schema

Neon PostgreSQL, 13 tables:

| Tables | What they hold |
|---|---|
| `restaurants` | Listings: location, hours, photos, buffet score and days |
| `restaurant_feedback`, `restaurant_submissions` | Votes and suggested restaurants |
| `restaurant_corrections`, `contact_messages`, `sponsorships` | Private: owner corrections, messages, sponsored spots |
| `analytics_daily`, `search_terms_daily` | Daily totals, with no personal data |
| `restaurant_facts`, `restaurant_lookups`, `chat_answers`, `chat_usage` | AI chat: website text, saved answers, usage caps |
| `admin_login_attempts` | Login rate limiting |

See [`web/db/schema.ts`](web/db/schema.ts) for every table.

### API Routes

| Endpoint | Description |
|---|---|
| `GET /api/restaurants` | Buffets filtered by region, confidence, search, or map area |
| `GET /api/photo` | Restaurant photos, without exposing the Google key |
| `GET /api/reviews` | Google reviews for one restaurant |
| `GET /api/feedback` | Vote counts for a list of `place_id`s |
| `POST /api/feedback` | Vote on a listing |
| `POST /api/submissions` | Suggest a restaurant |
| `POST /api/contact` | Send a message |
| `POST /api/chat` | Ask the AI chat a question |
| `POST /api/analyze-schedule` | Work out a restaurant's buffet days from its reviews |
| `GET /api/sponsored` | Sponsored spots running now |
| `POST /api/events` | Anonymous daily visit counts |

Admin routes under `/api/admin`, and `GET /api/submissions`, need an admin login.

The restaurants API automatically uses **Neon DB in production** and uses **local JSON files in development** when `DATABASE_URL` is not set. If the database is down, it serves the committed JSON files instead.

---

## Running Locally

### Prerequisites
- Node.js 20+ (22 for `npm run thumbs`)
- Python 3.9+
- Google Places API key (with Places API New + Maps JavaScript API enabled)
- Neon PostgreSQL connection string (or use local JSON files without one)

### Web App

```bash
git clone https://github.com/arpan-ghosh/buffetfindr
cd buffetfindr/web

# Install dependencies
npm install

# Set up environment
cp .env.local.example .env.local
# Edit .env.local with your NEXT_PUBLIC_GOOGLE_MAPS_API_KEY (map)
# and GOOGLE_PLACES_API_KEY (photos and reviews)
# (DATABASE_URL optional — app uses local JSON files without it)

# Start dev server
npm run dev
# → http://localhost:3000
```

### Scraper

```bash
cd scraper

# Install Python dependencies
pip install -r requirements.txt

# Set up API key
cp .env.example .env
# Edit .env with your GOOGLE_PLACES_API_KEY

# Scrape a region (takes ~15-20 min)
python main.py --state maryland
# Run `python main.py --help` for every region

# Copy output to web app
cp data/maryland_buffets.json ../web/data/

# Seed the database (requires DATABASE_URL in web/.env.local)
cd ../web && npm run db:seed
```

### Mobile App

```bash
cd mobile
npm install --legacy-peer-deps

# Run on iOS Simulator (requires macOS + Xcode)
npx expo run:ios

# After adding new native packages, rebuild:
npx expo run:ios  # (always full rebuild for native changes)
```

---

## Deployment

### Web (Vercel)

Every push to `main` auto-deploys via GitHub integration. Manual deploy, from the repo root:

```bash
vercel --prod
```

### iOS (App Store via EAS)

```bash
cd mobile

# Production build + auto-submit to App Store Connect
npx eas-cli@latest build --platform ios --profile production --auto-submit

# Check build status
npx eas-cli@latest build:list --platform ios --limit 5

# Submit a specific build manually
npx eas-cli@latest submit --platform ios --id <build-id>
```

---

## Adding a New City

1. Add a coordinate grid to `STATE_MAP` in `scraper/locations.py`
2. Run the scraper: `python scraper/main.py --state <region>` (this makes paid Google API calls)
3. Copy the output: `cp scraper/data/<region>_buffets.json web/data/`
4. Add the region to the list in `web/scripts/seed.ts`
5. Add it to `REGION_DEFS` in `web/lib/regions.ts`, with bounding boxes if it shares a state with another metro
6. Add its label and description to `web/lib/region-meta.ts` and its names to `web/lib/seo.ts`
7. Add its map view to `web/components/RestaurantMap.tsx` (previous design)
8. Add it to `REGIONS` in `mobile/lib/regions.ts`
9. Load it into the database: `cd web && npm run db:seed -- <region>`
10. Commit and push to `main`. The restaurant list is cached for 30 days, so new rows show only after a deploy

---

## Contributing

Found a buffet we're missing? Use the **Submit** button in the app or web.

Found a bug? Open an issue on GitHub.

Want to expand coverage to a new city? The scraper is fully parameterized — PRs welcome.

---

## License

MIT — free to use, modify, and distribute.

---

*Built with Claude Code · Powered by Google Places API · Hosted on Vercel · Database by Neon*
