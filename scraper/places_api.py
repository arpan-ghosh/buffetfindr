"""Google Places API (New) wrapper."""

import json
import re
import time
import logging
import requests
from pathlib import Path
from typing import Dict, Optional

logger = logging.getLogger(__name__)

BASE = "https://places.googleapis.com/v1/places"


class RunStopped(BaseException):
    """
    No more requests may be sent: the run's ceiling is reached, or Google is refusing them.
    A BaseException so the `except Exception` handlers around API calls cannot swallow it.
    """


# Every text search and place details request of this run, counted before it is sent,
# so failed ones count too.
request_counts = {"search": 0, "details": 0}
stopped: Optional[str] = None  # why the run was cut short
_max_requests: Optional[int] = None
_refused = set()  # kinds Google has refused; the other kind may still work
_cache_path: Optional[Path] = None
_cache: Dict[str, Dict] = {}

PER_MINUTE_WAIT_SECONDS = 61
MAX_WAITS_IN_A_ROW = 5


def set_request_limit(max_requests: Optional[int]) -> None:
    """Start a new count with a hard ceiling on Google requests (None = no ceiling)."""
    global _max_requests, stopped
    _max_requests = max_requests
    stopped = None
    _refused.clear()
    for kind in request_counts:
        request_counts[kind] = 0


def set_resume_cache(path: Optional[Path]) -> None:
    """
    Keep every answer in this file as it arrives, and reuse what is already there without
    asking Google again, so an interrupted run never pays for the same request twice.
    """
    global _cache_path
    _cache_path = Path(path) if path else None
    _cache.clear()
    if not _cache_path or not _cache_path.exists():
        return
    text = _cache_path.read_text()
    for line in text.splitlines():
        try:
            item = json.loads(line)
            _cache[item["key"]] = item["data"]
        except (ValueError, KeyError):
            pass  # a line cut short by a crash
    if text and not text.endswith("\n"):
        with _cache_path.open("a") as f:
            f.write("\n")


def _remember(key: str, data: Dict) -> Dict:
    if _cache_path:
        _cache[key] = data
        _cache_path.parent.mkdir(parents=True, exist_ok=True)
        with _cache_path.open("a") as f:
            f.write(json.dumps({"key": key, "data": data}) + "\n")
    return data


def _stop(reason: str) -> None:
    global stopped
    stopped = stopped or reason
    raise RunStopped(reason)


def _send(kind: str, request):
    """
    Send one request, waiting out a per-minute limit. Every attempt counts against the
    ceiling. Any other 403 or 429 (daily quota, bad key) ends that kind of request.
    """
    waits = 0
    while True:
        if kind in _refused:
            raise RunStopped(stopped)
        if _max_requests is not None and sum(request_counts.values()) >= _max_requests:
            _stop(f"request ceiling of {_max_requests} reached")
        request_counts[kind] += 1
        resp = request()
        if resp.status_code not in (403, 429):
            return resp
        if resp.status_code == 429 and re.search(r"per ?minute", resp.text, re.I) and waits < MAX_WAITS_IN_A_ROW:
            waits += 1
            logger.warning("Google's per-minute limit reached; waiting a minute")
            time.sleep(PER_MINUTE_WAIT_SECONDS)
            continue
        _refused.add(kind)
        _stop(f"Google refused a {kind} request with HTTP {resp.status_code}: {resp.text[:300]}")

SEARCH_FIELDS = "places.id,places.displayName,places.formattedAddress,places.types,places.businessStatus,places.location,nextPageToken"
SEARCH_FIELDS_RANKED = SEARCH_FIELDS + ",places.rating,places.userRatingCount"

DETAIL_FIELDS = ",".join([
    "id",
    "displayName",
    "formattedAddress",
    "location",
    "nationalPhoneNumber",
    "websiteUri",
    "regularOpeningHours",
    "rating",
    "userRatingCount",
    "reviews",
    "photos",
    "priceLevel",
    "types",
    "businessStatus",
    "editorialSummary",
])


def text_search(query: str, location: dict, radius: int, api_key: str, page_token: Optional[str] = None, field_mask: str = SEARCH_FIELDS) -> dict:
    headers = {
        "X-Goog-Api-Key": api_key,
        "X-Goog-FieldMask": field_mask,
        "Content-Type": "application/json",
    }
    body = {
        "textQuery": query,
        "locationBias": {
            "circle": {
                "center": {"latitude": location["lat"], "longitude": location["lng"]},
                "radius": float(radius),
            }
        },
        "maxResultCount": 20,
        "includedType": "restaurant",
    }
    if page_token:
        body["pageToken"] = page_token
    # Don't send regionCode: Google then leaves that country's name out of formattedAddress,
    # which main.py relies on to keep out places across a border.

    key = "search " + json.dumps([body, field_mask], sort_keys=True)
    if key in _cache:
        return _cache[key]
    if page_token:
        time.sleep(2)

    resp = _send("search", lambda: requests.post(f"{BASE}:searchText", json=body, headers=headers, timeout=15))
    resp.raise_for_status()
    return _remember(key, resp.json())


def place_details(place_id: str, api_key: str) -> dict:
    key = "details " + place_id
    if key in _cache:
        return _cache[key]
    headers = {
        "X-Goog-Api-Key": api_key,
        "X-Goog-FieldMask": DETAIL_FIELDS,
    }
    resp = _send("details", lambda: requests.get(f"{BASE}/{place_id}?languageCode=en", headers=headers, timeout=15))
    if resp.status_code != 200:
        logger.warning(f"Place details {place_id}: HTTP {resp.status_code}")
        return {}
    return _remember(key, resp.json())


def photo_url(photo_name: str, api_key: str, max_width: int = 800) -> str:
    return f"https://places.googleapis.com/v1/{photo_name}/media?maxWidthPx={max_width}&key={api_key}"
