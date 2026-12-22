#!/usr/bin/env python3
"""
Indian Buffet Finder — Data Scraper
Usage:
    python main.py --state maryland
    python main.py --state virginia
    python main.py --state dc
    python main.py --state all
    python main.py --state houston --top 20   # top-N scan for a new metro
"""

import argparse
import csv
import json
import logging
import math
import os
import re
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Optional

from dotenv import load_dotenv

import places_api
import scorer
import website_checker
from locations import STATE_MAP

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-7s  %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger(__name__)

API_KEY = os.environ.get("GOOGLE_PLACES_API_KEY", "")
SEARCH_RADIUS = 12_000   # 12 km per circle
DATA_DIR = Path(__file__).parent / "data"
WEB_DATA_DIR = Path(__file__).parent.parent / "web" / "data"

SEARCH_QUERIES = [
    ("Indian restaurant",      False),
    ("Indian buffet",          True),
    ("Indian Sunday buffet",   True),
    ("Indian weekend buffet",  True),
]

OVERRIDES_FILE = Path(__file__).parent / "known_buffets_override.json"

NON_SOUTH_ASIAN_TERMS = [
    "uyghur", "uighur", "chinese", "sushi", "ramen", "thai",
    "vietnamese", "korean", "japanese", "mexican", "italian",
    "pizza", "burger", "taco", "mediterranean", "turkish", "ichibanya",
    "persian", "lebanese", "syrian", "greek", "brazilian", "ethiopian",
]

# Name hints for South Asian places Google doesn't type as indian_restaurant
SOUTH_ASIAN_NAME_HINTS = [
    "indian", "india", "nepal", "himalaya", "bangladesh", "pakistan", "lahori", "lahore",
    "sri lanka", "biryani", "tandoor", "tandoori", "curry", "masala", "dosa",
    "desi", "punjab", "mughal", "mogul", "tikka", "naan", "saffron", "bombay", "delhi",
    "mumbai", "chennai", "hyderabad", "kolkata", "bengal", "kebab", "chaat",
    "taj", "indo-", "indo ", "tiffin", "haveli", "namaste", "sherpa", "everest",
    "gurkha", "maharaja", "nawab", "nawaab", "bawarchi", "darbar", "pakwan", "thali",
    "udupi", "madras", "kerala", "karachi", "kashmir", "jaipur", "chutney",
    "kathmandu", "dhaka", "lucknow", "deccan", "nizam", "balti", "karahi", "dhaba", "shahi",
]

SOUTH_ASIAN_TYPES = {
    "indian_restaurant",
    "north_indian_restaurant",
    "south_indian_restaurant",
    "pakistani_restaurant",
    "bangladeshi_restaurant",
    "sri_lankan_restaurant",
    "nepalese_restaurant",
}

# locationBias is only a hint — Google can return places hundreds of miles away
MAX_KM_FROM_ANCHOR = 20
MIN_REVIEWS_FOR_RANKING = 15
MIN_RATING_FOR_RANKING = 3.5


def load_overrides() -> Dict[str, Dict]:
    """Load known_buffets_override.json → {place_id: entry}."""
    if not OVERRIDES_FILE.exists():
        return {}
    with open(OVERRIDES_FILE) as f:
        entries = json.load(f)
    return {e["place_id"]: e for e in entries if e.get("place_id")}


def load_existing_records(state_key: str) -> Dict[str, Dict]:
    """
    Load previously scraped records for `state_key` from both `web/data/{state}_all.json`
    and `scraper/data/{state}_raw.json` (higher buffet_score wins per place_id).
    """
    existing = {}  # type: Dict[str, Dict]
    for path in (DATA_DIR / f"{state_key}_raw.json", WEB_DATA_DIR / f"{state_key}_all.json"):
        if not path.exists():
            continue
        with open(path) as f:
            rows = json.load(f)
        for r in rows:
            pid = r.get("place_id")
            if not pid:
                continue
            prev = existing.get(pid)
            if prev is None or (r.get("buffet_score") or 0) >= (prev.get("buffet_score") or 0):
                existing[pid] = r
    return existing


def _upgrade_existing_buffet_signal(record: Dict, query: str) -> Dict:
    """
    If a previously scraped place was found via 'Indian restaurant' and is now also matched
    by an 'Indian buffet' query, apply the +20 bonus without re-fetching Place Details.
    """
    evidence = list(record.get("buffet_evidence") or [])
    if "matched 'Indian buffet' search query" in evidence:
        return record
    score = record.get("buffet_score") or 0
    has_negative = any("negative buffet signals" in e for e in evidence)
    if has_negative and score == 0:
        return record
    new_score = min(100, score + 20)
    updated = dict(record)
    updated["buffet_score"] = new_score
    updated["buffet_confidence"] = scorer.confidence_label(new_score)
    updated["is_buffet"] = bool(record.get("is_buffet") or new_score >= 30)
    updated["buffet_evidence"] = evidence + ["matched 'Indian buffet' search query"]
    updated["found_via"] = query
    return updated


def scrape_state(
    state_key: str,
    overrides: Dict[str, Dict],
    max_pages: int = 3,
    existing_by_id: Dict[str, Dict] = None,
) -> List[Dict]:
    state_cfg = STATE_MAP[state_key]
    locations = state_cfg["locations"]
    state_abbr = state_cfg["abbr"]
    existing_by_id = existing_by_id or {}

    candidates = {}  # type: Dict[str, Dict]
    seen_ids = set()  # type: ignore
    results = []  # type: List[Dict]
    calls_before = dict(places_api.request_counts)
    reused = 0
    upgraded = 0

    # Only apply overrides that belong to this state
    state_overrides = {
        pid: ov for pid, ov in overrides.items()
        if ov.get("state", "").upper() == state_abbr.upper()
    }

    logger.info(f"{'='*60}")
    logger.info(
        f"Scraping {state_key.upper()} — {len(locations)} search points × "
        f"{len(SEARCH_QUERIES)} queries (up to {max_pages} pages each)"
    )
    if existing_by_id:
        logger.info(f"  {len(existing_by_id)} existing record(s) cached — skipping Place Details for known IDs")
    if state_overrides:
        logger.info(f"  {len(state_overrides)} manual override(s) loaded")
    logger.info(f"{'='*60}")

    # Phase 1: Collect unique candidates across all grid points, queries, and pages.
    # Collecting before fetching details ensures places found under both "Indian restaurant"
    # and "Indian buffet" keep their +20 buffet-query bonus, and lets us drop >20 km drift
    # before spending Place Details API calls.
    searching = True
    for location in locations:
        for query, is_buffet_query in SEARCH_QUERIES:
            if not searching:
                break
            logger.info(f"  [{location['name']}] '{query}'")
            page_token = None
            page = 0

            while True:
                try:
                    data = places_api.text_search(
                        query=query,
                        location=location,
                        radius=state_cfg.get("radius", SEARCH_RADIUS),
                        api_key=API_KEY,
                        page_token=page_token,
                    )
                except places_api.RunStopped as e:
                    logger.warning(f"    Stopping searches: {e}")
                    searching = False
                    break
                except Exception as e:
                    logger.error(f"    Search error: {e}")
                    break

                # Places API (New) uses HTTP errors, not a status field
                if "error" in data:
                    err = data["error"]
                    logger.error(f"    API error {err.get('code')}: {err.get('message')}")
                    break

                places = data.get("places", [])
                if not places:
                    break

                for place in places:
                    pid = place.get("id")
                    if not pid:
                        continue

                    # Exclude non-South-Asian places (especially on paginated pages 2-3,
                    # where Google backfills generic buffets and unrelated cuisines)
                    if not _is_south_asian(place, state_cfg):
                        continue

                    # Drop places across a border (only checked where the region says so)
                    if not _in_country(place.get("formattedAddress", ""), state_cfg):
                        continue

                    # Drop places far outside the metro grid (locationBias is only a hint)
                    if _km_to_nearest_anchor(place, locations) > MAX_KM_FROM_ANCHOR:
                        continue

                    c = candidates.setdefault(
                        pid,
                        {"buffet_query": False, "query": query, "anchor": location["name"]},
                    )
                    if is_buffet_query and not c["buffet_query"]:
                        c.update(buffet_query=True, query=query)

                page_token = data.get("nextPageToken")
                page += 1
                if not page_token or page >= max_pages:
                    break

    new_count = sum(1 for pid in candidates if pid not in existing_by_id)
    logger.info(
        f"  Collected {len(candidates)} unique candidates in "
        f"{places_api.request_counts['search'] - calls_before['search']} search calls "
        f"({new_count} new, {len(candidates) - new_count} already known)"
    )

    # Phase 2: Fetch full details, check websites, and score each new candidate.
    for pid, c in candidates.items():
        seen_ids.add(pid)
        if pid in existing_by_id:
            rec = existing_by_id[pid]
            if c["buffet_query"]:
                upgraded_rec = _upgrade_existing_buffet_signal(rec, c["query"])
                if upgraded_rec is not rec:
                    upgraded += 1
                    logger.info(
                        f"    ↑ UPGRADED  [{rec.get('buffet_score', 0):3d}→{upgraded_rec['buffet_score']:3d}]  "
                        f"{upgraded_rec.get('name', pid)}"
                    )
                rec = upgraded_rec
            results.append(rec)
            reused += 1
            continue

        time.sleep(0.08)

        try:
            details = places_api.place_details(pid, API_KEY)
        except places_api.RunStopped:
            continue   # carry on: already-known places further down cost nothing
        except Exception as e:
            logger.error(f"    Details error for {pid}: {e}")
            continue

        if not details:
            continue

        # New API field names
        name     = details.get("displayName", {}).get("text", "")
        address  = details.get("formattedAddress", "")
        lat      = details.get("location", {}).get("latitude")
        lng      = details.get("location", {}).get("longitude")
        phone    = details.get("nationalPhoneNumber", "")
        website  = details.get("websiteUri", "")
        hours_text    = details.get("regularOpeningHours", {}).get("weekdayDescriptions", [])
        hours_periods = details.get("regularOpeningHours", {}).get("periods", [])
        photo_refs = [
            p.get("name") for p in details.get("photos", [])[:5] if p.get("name")
        ]

        # Website buffet check
        web_has_buffet, web_kws = False, []
        if website:
            web_has_buffet, web_kws = website_checker.check(website, state_cfg.get("ignore_phrases", ()))

        # Score (scorer reads displayName and reviews from details)
        score, evidence = scorer.score(
            details,
            search_was_buffet_query=c["buffet_query"],
            website_keywords=web_kws if web_has_buffet else None,
            ignore_phrases=state_cfg.get("ignore_phrases", ()),
        )
        confidence = scorer.confidence_label(score)
        is_buffet = score >= 30

        # Manual override: force is_buffet regardless of score
        if pid in state_overrides:
            is_buffet = True
            ov_notes = state_overrides[pid].get("notes", "")
            evidence = [f"manually verified buffet{': ' + ov_notes if ov_notes else ''}"] + evidence
            logger.info(f"    ★ OVERRIDE applied for {name}")

        record = {
            "place_id":          pid,
            "name":              name,
            "address":           address,
            "lat":               lat,
            "lng":               lng,
            "phone":             phone,
            "website":           website,
            "rating":            details.get("rating"),
            "review_count":      details.get("userRatingCount"),
            "price_level":       details.get("priceLevel"),
            "business_status":   details.get("businessStatus"),
            "hours":             hours_text,
            "hours_periods":     hours_periods,
            "photo_refs":        photo_refs,
            "types":             details.get("types", []),
            "buffet_score":      score,
            "buffet_confidence": confidence,
            "buffet_evidence":   evidence,
            "is_buffet":         is_buffet,
            "state":             _state_from_address(address, state_abbr) if state_cfg.get("state_from_address") else state_abbr,
            "found_via":         c["query"],
            "search_location":   c["anchor"],
            "scraped_at":        datetime.utcnow().isoformat() + "Z",
        }

        results.append(record)
        tag = "✓ BUFFET" if is_buffet else "  ------"
        logger.info(f"    {tag}  [{score:3d}]  {name}")

    # Inject any overrides that the search never surfaced
    for pid, ov in state_overrides.items():
        if pid in seen_ids:
            continue
        logger.info(f"  Fetching override not found in search: {ov.get('name', pid)}")
        time.sleep(0.08)
        try:
            details = places_api.place_details(pid, API_KEY)
        except places_api.RunStopped:
            break
        except Exception as e:
            logger.error(f"    Override details error for {pid}: {e}")
            continue
        if not details:
            continue

        name     = details.get("displayName", {}).get("text", "") or ov.get("name", "")
        address  = details.get("formattedAddress", "") or ov.get("address", "")
        ov_notes = ov.get("notes", "")
        website  = details.get("websiteUri", "")
        web_has_buffet, web_kws = False, []
        if website:
            web_has_buffet, web_kws = website_checker.check(website, state_cfg.get("ignore_phrases", ()))
        score, evidence = scorer.score(
            details,
            website_keywords=web_kws if web_has_buffet else None,
            ignore_phrases=state_cfg.get("ignore_phrases", ()),
        )
        evidence = [f"manually verified buffet{': ' + ov_notes if ov_notes else ''}"] + evidence

        record = {
            "place_id":          pid,
            "name":              name,
            "address":           address,
            "lat":               details.get("location", {}).get("latitude"),
            "lng":               details.get("location", {}).get("longitude"),
            "phone":             details.get("nationalPhoneNumber", ""),
            "website":           website,
            "rating":            details.get("rating"),
            "review_count":      details.get("userRatingCount"),
            "price_level":       details.get("priceLevel"),
            "business_status":   details.get("businessStatus"),
            "hours":             details.get("regularOpeningHours", {}).get("weekdayDescriptions", []),
            "hours_periods":     details.get("regularOpeningHours", {}).get("periods", []),
            "photo_refs":        [p.get("name") for p in details.get("photos", [])[:5] if p.get("name")],
            "types":             details.get("types", []),
            "buffet_score":      score,
            "buffet_confidence": scorer.confidence_label(score),
            "buffet_evidence":   evidence,
            "is_buffet":         True,
            "state":             state_abbr,
            "found_via":         "manual override",
            "search_location":   ov.get("search_location", ""),
            "scraped_at":        datetime.utcnow().isoformat() + "Z",
        }
        results.append(record)
        seen_ids.add(pid)
        logger.info(f"    ★ OVERRIDE  [{score:3d}]  {name}")

    logger.info(
        f"  API usage ({state_key}): "
        f"{places_api.request_counts['search'] - calls_before['search']} text searches, "
        f"{places_api.request_counts['details'] - calls_before['details']} place details "
        f"(reused={reused}, upgraded={upgraded})"
    )
    return results


def _is_excluded_name(name: str, state_cfg: Optional[Dict] = None) -> bool:
    lower = name.lower()
    extra = (state_cfg or {}).get("name_excludes", [])
    return any(t in lower for t in NON_SOUTH_ASIAN_TERMS + extra)


def _is_south_asian(place: Dict, state_cfg: Optional[Dict] = None) -> bool:
    name = place.get("displayName", {}).get("text", "").lower()
    if _is_excluded_name(name, state_cfg):
        return False
    if any(t in SOUTH_ASIAN_TYPES for t in place.get("types", [])):
        return True
    extra = (state_cfg or {}).get("name_hints", [])
    return any(h in name for h in SOUTH_ASIAN_NAME_HINTS + extra)


def _ends_in_country(address: str, country: str) -> bool:
    """True for "…, Singapore 217959" or "…, Singapore": the country, then maybe a postal code."""
    return re.search(rf"\b{re.escape(country)}(?:\s+\d{{4,6}})?\s*$", address) is not None


def _in_country(address: str, state_cfg: Dict) -> bool:
    """
    For regions with a "country", keep only addresses in it. The anchor distance alone
    would let in Johor Bahru and Batam next to Singapore.
    """
    country = state_cfg.get("country")
    return not country or _ends_in_country(address, country)


def _state_from_address(address: str, default: str) -> str:
    """Metros can straddle a state/province line — trust the US ZIP, Canadian postal code, or UK/Singapore suffix."""
    if address.endswith(", UK") or address.endswith(", United Kingdom"):
        return "UK"
    if _ends_in_country(address, "Singapore"):
        return "SG"
    m = re.search(r", ([A-Z]{2}) (?:\d{5}|[A-Z]\d[A-Z]\s?\d[A-Z]\d)", address)
    return m.group(1) if m else default


def _km_to_nearest_anchor(place: Dict, anchors: List[Dict]) -> float:
    loc = place.get("location") or {}
    if "latitude" not in loc:
        return 0.0  # no coordinates to judge by; keep
    lat, lng = loc["latitude"], loc["longitude"]
    def hav(a):
        p1, p2 = math.radians(lat), math.radians(a["lat"])
        dp, dl = p2 - p1, math.radians(a["lng"] - lng)
        h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
        return 6371 * 2 * math.asin(math.sqrt(h))
    return min(hav(a) for a in anchors)


def scrape_top(state_key: str, top_n: int, overrides: Dict[str, Dict], max_pages: int = 3) -> List[Dict]:
    """
    Cheap metro scan: search only, rank candidates by prominence
    (rating × ln(1 + reviews)), then fetch details + score just the top N.
    """
    state_cfg = STATE_MAP[state_key]
    state_abbr = state_cfg["abbr"]
    candidates = {}  # type: Dict[str, Dict]

    logger.info(f"{'='*60}")
    logger.info(f"TOP {top_n} — {state_key.upper()} — {len(state_cfg['locations'])} anchors × {len(SEARCH_QUERIES)} queries (search only)")
    logger.info(f"{'='*60}")

    for location in state_cfg["locations"]:
        for query, is_buffet_query in SEARCH_QUERIES:
            if places_api.stopped:
                break
            logger.info(f"  [{location['name']}] '{query}'")
            page_token = None
            for _ in range(max_pages):
                try:
                    data = places_api.text_search(
                        query=query, location=location,
                        radius=state_cfg.get("radius", SEARCH_RADIUS),
                        api_key=API_KEY, page_token=page_token,
                        field_mask=places_api.SEARCH_FIELDS_RANKED,
                    )
                except places_api.RunStopped as e:
                    logger.warning(f"    Stopping searches: {e}")
                    break
                except Exception as e:
                    logger.error(f"    Search error: {e}")
                    break
                if "error" in data:
                    err = data["error"]
                    logger.error(f"    API error {err.get('code')}: {err.get('message')}")
                    break
                for place in data.get("places", []):
                    pid = place.get("id")
                    if not pid or not _is_south_asian(place, state_cfg):
                        continue
                    c = candidates.setdefault(pid, {"place": place, "buffet_query": False, "query": query, "anchor": location["name"]})
                    if is_buffet_query and not c["buffet_query"]:
                        c.update(buffet_query=True, query=query)
                page_token = data.get("nextPageToken")
                if not page_token:
                    break

    def prominence(c: Dict) -> float:
        p = c["place"]
        return (p.get("rating") or 0) * math.log(1 + (p.get("userRatingCount") or 0))

    eligible = [
        (pid, c) for pid, c in candidates.items()
        if c["place"].get("businessStatus", "OPERATIONAL") == "OPERATIONAL"
        and _in_country(c["place"].get("formattedAddress", ""), state_cfg)
        and _km_to_nearest_anchor(c["place"], state_cfg["locations"]) <= MAX_KM_FROM_ANCHOR
        and (c["place"].get("userRatingCount") or 0) >= MIN_REVIEWS_FOR_RANKING
        and (c["place"].get("rating") or 0) >= MIN_RATING_FOR_RANKING
    ]
    eligible.sort(key=lambda kv: prominence(kv[1]), reverse=True)
    finalists = eligible[:top_n]
    logger.info(f"  {len(candidates)} South Asian candidates → {len(eligible)} eligible → top {len(finalists)}")

    results = []  # type: List[Dict]
    for rank, (pid, c) in enumerate(finalists, 1):
        time.sleep(0.08)
        try:
            details = places_api.place_details(pid, API_KEY)
        except places_api.RunStopped as e:
            logger.warning(f"    Stopping details: {e}")
            break
        if not details:
            continue
        name = details.get("displayName", {}).get("text", "")
        website = details.get("websiteUri", "")
        ignore_phrases = state_cfg.get("ignore_phrases", ())
        web_has_buffet, web_kws = (website_checker.check(website, ignore_phrases) if website else (False, []))
        score, evidence = scorer.score(
            details,
            search_was_buffet_query=c["buffet_query"],
            website_keywords=web_kws if web_has_buffet else None,
            ignore_phrases=ignore_phrases,
        )
        is_buffet = score >= 30
        if pid in overrides and overrides[pid].get("state", "").upper() == state_abbr.upper():
            is_buffet = True
            ov_notes = overrides[pid].get("notes", "")
            evidence = [f"manually verified buffet{': ' + ov_notes if ov_notes else ''}"] + evidence

        results.append({
            "place_id":          pid,
            "name":              name,
            "address":           details.get("formattedAddress", ""),
            "lat":               details.get("location", {}).get("latitude"),
            "lng":               details.get("location", {}).get("longitude"),
            "phone":             details.get("nationalPhoneNumber", ""),
            "website":           website,
            "rating":            details.get("rating"),
            "review_count":      details.get("userRatingCount"),
            "price_level":       details.get("priceLevel"),
            "business_status":   details.get("businessStatus"),
            "hours":             details.get("regularOpeningHours", {}).get("weekdayDescriptions", []),
            "hours_periods":     details.get("regularOpeningHours", {}).get("periods", []),
            "photo_refs":        [p.get("name") for p in details.get("photos", [])[:5] if p.get("name")],
            "types":             details.get("types", []),
            "buffet_score":      score,
            "buffet_confidence": scorer.confidence_label(score),
            "buffet_evidence":   evidence,
            "is_buffet":         is_buffet,
            "state":             _state_from_address(details.get("formattedAddress", ""), state_abbr),
            "found_via":         c["query"],
            "search_location":   c["anchor"],
            "metro_rank":        rank,
            "scraped_at":        datetime.utcnow().isoformat() + "Z",
        })
        tag = "✓ BUFFET" if is_buffet else "  ------"
        logger.info(f"    #{rank:2d} {tag}  [{score:3d}]  {name}  ({details.get('rating')}★, {details.get('userRatingCount')})")

    return results


def merge_with_existing(results: List[Dict], state_key: str, overrides: Dict[str, Dict]) -> List[Dict]:
    """
    Merge new scrape results with existing `web/data/{state}_all.json` and
    `scraper/data/{state}_raw.json` snapshots.
    Rule: higher buffet_score wins (ties prefer the newly scraped record);
    non-South-Asian names and places > MAX_KM_FROM_ANCHOR from all grid anchors are dropped
    (manual overrides are always preserved).
    """
    existing = list(load_existing_records(state_key).values())
    if not existing:
        return results

    state_cfg = STATE_MAP[state_key]
    anchors = state_cfg["locations"]

    def eligible(r: Dict) -> bool:
        if r.get("place_id") in overrides or r.get("found_via") == "manual override":
            return True
        if _is_excluded_name(r.get("name") or "", state_cfg):
            return False
        if not _in_country(r.get("address") or "", state_cfg):
            return False
        lat, lng = r.get("lat"), r.get("lng")
        if lat is not None and lng is not None:
            dist = _km_to_nearest_anchor({"location": {"latitude": lat, "longitude": lng}}, anchors)
            if dist > MAX_KM_FROM_ANCHOR:
                return False
        return True

    merged = {}  # type: Dict[str, Dict]
    for r in existing:
        pid = r.get("place_id")
        if pid and eligible(r):
            merged[pid] = r

    for r in results:
        pid = r.get("place_id")
        if not pid or not eligible(r):
            continue
        prev = merged.get(pid)
        if prev is None or (r.get("buffet_score") or 0) >= (prev.get("buffet_score") or 0):
            merged[pid] = r

    logger.info(
        f"  Merged with existing {state_key}: {len(existing)} baseline + {len(results)} scanned → {len(merged)} unique"
    )
    return list(merged.values())


def save_results(results: List[Dict], state_key: str):
    DATA_DIR.mkdir(exist_ok=True)
    prefix = DATA_DIR / state_key

    # Full raw JSON
    raw_path = prefix.parent / f"{state_key}_raw.json"
    with open(raw_path, "w") as f:
        json.dump(results, f, indent=2)
    logger.info(f"Saved {len(results)} restaurants → {raw_path}")

    # Buffets only JSON
    buffets = [r for r in results if r["is_buffet"]]
    buffets_path = prefix.parent / f"{state_key}_buffets.json"
    with open(buffets_path, "w") as f:
        json.dump(buffets, f, indent=2)
    logger.info(f"Saved {len(buffets)} buffets → {buffets_path}")

    # Buffets CSV (human-readable for review)
    csv_path = prefix.parent / f"{state_key}_buffets.csv"
    csv_fields = [
        "name", "address", "phone", "website", "rating",
        "review_count", "buffet_score", "buffet_confidence",
        "buffet_evidence", "hours", "state",
    ]
    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=csv_fields)
        writer.writeheader()
        for r in buffets:
            writer.writerow({
                **{k: r.get(k) for k in csv_fields},
                "buffet_evidence": "; ".join(r.get("buffet_evidence", [])),
                "hours": " | ".join(r.get("hours", [])),
            })
    logger.info(f"Saved CSV → {csv_path}")

    return len(buffets)


def _non_negative(raw: str) -> int:
    value = int(raw)
    if value < 0:
        raise argparse.ArgumentTypeError("must be 0 or more")
    return value


def main():
    if not API_KEY:
        logger.error("GOOGLE_PLACES_API_KEY not set. Copy .env.example → .env and add your key.")
        return

    parser = argparse.ArgumentParser(description="Indian Buffet Finder scraper")
    parser.add_argument(
        "--state",
        choices=list(STATE_MAP.keys()) + ["all"],
        default="maryland",
        help="Which state to scrape (default: maryland)",
    )
    parser.add_argument(
        "--top", type=int, default=0,
        help="Search-only scan; fetch details for the top N restaurants by prominence",
    )
    parser.add_argument(
        "--max-pages", type=int, default=3,
        help="Maximum Text Search pages per query (1-3, default 3 = up to 60 results)",
    )
    parser.add_argument(
        "--merge", action="store_true",
        help="Merge with existing web/data and scraper/data snapshots (higher buffet_score wins)",
    )
    parser.add_argument(
        "--skip-existing", action="store_true",
        help="Skip Place Details calls for place_ids already in existing snapshots (still upgrades buffet-query bonus)",
    )
    parser.add_argument(
        "--max-requests", type=_non_negative, default=None,
        help="Hard ceiling on Google requests (text searches + place details) for the whole run",
    )
    args = parser.parse_args()

    states = list(STATE_MAP.keys()) if args.state == "all" else [args.state]
    overrides = load_overrides()
    if overrides:
        logger.info(f"Loaded {len(overrides)} manual override(s) from {OVERRIDES_FILE.name}")

    max_pages = max(1, min(args.max_pages, 3))
    places_api.set_request_limit(args.max_requests)
    if args.max_requests is not None:
        worst_searches = sum(len(STATE_MAP[s]["locations"]) for s in states) * len(SEARCH_QUERIES) * max_pages
        logger.info(f"Request ceiling: {args.max_requests} (searches alone can take up to {worst_searches})")
        if args.max_requests <= worst_searches:
            logger.warning("  The ceiling may be used up by searches, leaving none for place details")
    for state in states:
        existing = load_existing_records(state) if args.skip_existing else {}
        # Kept only while a run is unfinished, so a later refresh asks Google again
        resume_file = DATA_DIR / f"{state}_resume.jsonl"
        places_api.set_resume_cache(resume_file)
        results = (
            scrape_top(state, args.top, overrides, max_pages=max_pages)
            if args.top
            else scrape_state(state, overrides, max_pages=max_pages, existing_by_id=existing)
        )
        # A run cut short must not replace earlier data with less of it
        if args.merge or places_api.stopped:
            results = merge_with_existing(results, state, overrides)
        if places_api.stopped and not results:
            logger.warning(f"  {state.upper()}: nothing fetched before the run stopped; no files written")
            break
        buffet_count = save_results(results, state)
        if not places_api.stopped and resume_file.exists():
            resume_file.unlink()
        logger.info(
            f"\n  {state.upper()} DONE: {len(results)} Indian restaurants found, "
            f"{buffet_count} likely buffets\n"
        )
        if places_api.stopped:
            break

    logger.info(
        f"Google requests sent: {places_api.request_counts['search']} text searches, "
        f"{places_api.request_counts['details']} place details"
    )
    if places_api.stopped:
        logger.warning(
            f"STOPPED, results are INCOMPLETE: {places_api.stopped}. "
            "To finish, run the same command again; answers already received are reused at no cost."
        )
        sys.exit(2)


if __name__ == "__main__":
    main()
