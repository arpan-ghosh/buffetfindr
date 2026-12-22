"""Google Places API (New) wrapper."""

import time
import logging
import requests
from typing import Dict, Optional

logger = logging.getLogger(__name__)

BASE = "https://places.googleapis.com/v1/places"


class RequestLimitReached(BaseException):
    """
    Raised instead of sending a request that would pass the run's ceiling. It is a
    BaseException so the `except Exception` handlers around API calls cannot swallow it.
    """


# Every text search and place details request of this run, counted before it is sent,
# so failed ones count too.
request_counts = {"search": 0, "details": 0}
limit_reached = False
_max_requests: Optional[int] = None


def set_request_limit(max_requests: Optional[int]) -> None:
    """Start a new count with a hard ceiling on Google requests (None = no ceiling)."""
    global _max_requests, limit_reached
    _max_requests = max_requests
    limit_reached = False
    for kind in request_counts:
        request_counts[kind] = 0


def _count(kind: str) -> None:
    global limit_reached
    if _max_requests is not None and sum(request_counts.values()) >= _max_requests:
        limit_reached = True
        raise RequestLimitReached(f"request limit of {_max_requests} reached")
    request_counts[kind] += 1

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
    if page_token:
        time.sleep(2)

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

    _count("search")
    resp = requests.post(f"{BASE}:searchText", json=body, headers=headers, timeout=15)
    resp.raise_for_status()
    return resp.json()


def place_details(place_id: str, api_key: str) -> dict:
    headers = {
        "X-Goog-Api-Key": api_key,
        "X-Goog-FieldMask": DETAIL_FIELDS,
    }
    _count("details")
    resp = requests.get(f"{BASE}/{place_id}?languageCode=en", headers=headers, timeout=15)
    if resp.status_code != 200:
        logger.warning(f"Place details {place_id}: HTTP {resp.status_code}")
        return {}
    return resp.json()


def photo_url(photo_name: str, api_key: str, max_width: int = 800) -> str:
    return f"https://places.googleapis.com/v1/{photo_name}/media?maxWidthPx={max_width}&key={api_key}"
