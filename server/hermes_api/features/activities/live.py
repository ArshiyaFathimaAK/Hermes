"""UC-06 things to do on Google Places (New): sights, restaurants and tours near a place.

Kept down like place search (hermes_api/request_cache.py):

- One Text Search per category per place (3 per place), kept for a day. Details and "close by"
  come from that same answer, so opening a thing to do asks Google nothing more.
- Photos go through this server (`/activities/photos/...`) so the key never reaches the app,
  and each is fetched once, when someone first sees it.
- Identical requests share one call, and at most CALLS_PER_MINUTE go out.
- With DEMO_CACHE_DIR set, answers and photos are also kept on disk to survive a restart.

Raw answers are cached and turned into the app's shape on each request, so "open now" is
always worked out for the current time where the place is.
"""

import logging
import math
import time
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import quote, urlencode

import httpx

from ...config import get_settings
from ...errors import NotFound, UpstreamUnavailable
from ...ids import make_id, split_id
from ...request_cache import CachedCalls, CallLimit, Clock, DiskStore, TtlCache
from ...sample_data import sample_data
from ..places.provider import PlaceProvider
from .mock import MockActivityProvider
from .models import Activity, ActivityCategory, ActivityDetail, NearbyActivity

logger = logging.getLogger(__name__)

SEARCH_URL = "https://places.googleapis.com/v1/places:searchText"
DETAILS_URL = "https://places.googleapis.com/v1/places/{place_id}"
PHOTO_URL = "https://places.googleapis.com/v1/{name}/media"
FIELDS = [
    "id", "displayName", "primaryTypeDisplayName", "rating", "userRatingCount", "photos",
    "editorialSummary", "shortFormattedAddress", "formattedAddress", "regularOpeningHours",
    "utcOffsetMinutes", "priceLevel", "websiteUri", "googleMapsUri", "location",
]  # fmt: skip
SEARCH_FIELDS = ",".join(f"places.{field}" for field in FIELDS)
DETAIL_FIELDS = ",".join(FIELDS)

# (category, text query, Google type to keep to, how many)
SEARCHES: list[tuple[ActivityCategory, str, str | None, int]] = [
    ("sights", "top sights in {name}", "tourist_attraction", 8),
    ("food", "best restaurants in {name}", "restaurant", 8),
    ("tours", "guided tours in {name}", None, 5),
]
SEARCH_RADIUS_METERS = 15000
PHOTO_WIDTH = 800

LIST_SECONDS = 24 * 60 * 60
PHOTO_SECONDS = 24 * 60 * 60
CACHE_SIZE = 2000
PHOTO_CACHE_SIZE = 150
CALLS_PER_MINUTE = 60
NEARBY_COUNT = 3

NOT_FOUND = "We could not find that."
BUSY = "Things to do are busy right now. Try again in a minute."
DOWN = "Things to do are not responding. Try again soon."

PRICE_LEVELS = {
    "PRICE_LEVEL_FREE": 0,
    "PRICE_LEVEL_INEXPENSIVE": 1,
    "PRICE_LEVEL_MODERATE": 2,
    "PRICE_LEVEL_EXPENSIVE": 3,
    "PRICE_LEVEL_VERY_EXPENSIVE": 4,
}
# Rough spend per person, in USD, for each of Google's price levels: what the trip cost (UC-11)
# adds up. An estimate, said as one in the app. Places without a price level have no price.
PRICE_ESTIMATES = {0: 0, 1: 15, 2: 30, 3: 60, 4: 100}
MINUTES_IN_WEEK = 7 * 24 * 60

# (method, url, headers, query, json body) -> (status code, decoded JSON body)
Send = Callable[[str, str, dict[str, str], dict[str, Any] | None, Any], Awaitable[tuple[int, Any]]]
# url -> image bytes
Download = Callable[[str], Awaitable[bytes]]


async def send_with_httpx(
    method: str, url: str, headers: dict[str, str], query: dict[str, Any] | None, body: Any
) -> tuple[int, Any]:
    try:
        async with httpx.AsyncClient(timeout=get_settings().outbound_timeout) as client:
            response = await client.request(method, url, headers=headers, params=query, json=body)
            return response.status_code, response.json()
    except (httpx.HTTPError, ValueError) as error:
        raise UpstreamUnavailable(DOWN) from error


async def download_with_httpx(url: str) -> bytes:
    try:
        async with httpx.AsyncClient(timeout=get_settings().outbound_timeout) as client:
            response = await client.get(url)
            response.raise_for_status()
            return response.content
    except httpx.HTTPError as error:
        raise UpstreamUnavailable(DOWN) from error


# ---------------------------------------------------------------- turning answers into activities


def review_count(count: Any) -> str | None:
    """72811 -> "73k", 1234 -> "1.2k", 87 -> "87"."""
    if not isinstance(count, int) or count <= 0:
        return None
    if count < 1000:
        return str(count)
    if count < 10000:
        return f"{count / 1000:.1f}".rstrip("0").rstrip(".") + "k"
    return f"{round(count / 1000)}k"


def local_now(raw: dict[str, Any], now: datetime) -> datetime | None:
    offset = raw.get("utcOffsetMinutes")
    return now + timedelta(minutes=offset) if isinstance(offset, int) else None


def opening(raw: dict[str, Any], now: datetime) -> tuple[str, bool]:
    """("Open now" | "Closed now" | "Open 24 hours" | "Hours not listed", open now?)."""
    periods = (raw.get("regularOpeningHours") or {}).get("periods") or []
    here = local_now(raw, now)
    if not periods or here is None:
        return "Hours not listed", False
    # Google writes an always-open place as one period that opens Sunday 0:00 and never closes.
    if len(periods) == 1 and "close" not in periods[0]:
        return "Open 24 hours", True
    # Minutes since Sunday 0:00, Google's numbering (0 = Sunday).
    minute = ((here.weekday() + 1) % 7) * 1440 + here.hour * 60 + here.minute
    for period in periods:
        start, end = period.get("open"), period.get("close")
        if not start or not end:
            continue
        opens = start.get("day", 0) * 1440 + start.get("hour", 0) * 60 + start.get("minute", 0)
        closes = end.get("day", 0) * 1440 + end.get("hour", 0) * 60 + end.get("minute", 0)
        if closes <= opens:
            closes += MINUTES_IN_WEEK
        if opens <= minute < closes or opens <= minute + MINUTES_IN_WEEK < closes:
            return "Open now", True
    return "Closed now", False


def todays_hours(raw: dict[str, Any], now: datetime) -> str | None:
    """Today's line of the opening hours, e.g. "9:00 AM – 5:00 PM"."""
    lines = (raw.get("regularOpeningHours") or {}).get("weekdayDescriptions") or []
    here = local_now(raw, now)
    if len(lines) != 7 or here is None:
        return None
    # Google lists Monday first, like Python's weekday().
    return lines[here.weekday()].partition(": ")[2] or None


def area(raw: dict[str, Any]) -> str:
    """ "1 Kinkakujichō, Kita Ward, Kyoto" -> "Kita Ward, Kyoto": the street adds nothing here."""
    short = raw.get("shortFormattedAddress") or raw.get("formattedAddress") or ""
    parts = [part.strip() for part in short.split(",") if part.strip()]
    return ", ".join(parts[1:] if len(parts) > 2 else parts)


def photo_path(raw: dict[str, Any]) -> tuple[str | None, str | None]:
    """The app's address for the first photo (through this server), and who took it."""
    photos = raw.get("photos") or []
    if not photos or not photos[0].get("name"):
        return None, None
    authors = photos[0].get("authorAttributions") or []
    credit = authors[0].get("displayName") if authors else None
    return f"/activities/photos/{photos[0]['name']}", f"Photo: {credit}" if credit else None


def activity_from(entry: dict[str, Any], now: datetime) -> Activity:
    """One cached entry ({category, placeId, raw}) as the app's Activity."""
    raw = entry["raw"]
    level = PRICE_LEVELS.get(raw.get("priceLevel") or "")
    status, open_now = opening(raw, now)
    image, credit = photo_path(raw)
    rating = raw.get("rating")
    return Activity(
        id=make_id("google", raw["id"]),
        place_id=entry.get("placeId") or "",
        category=entry.get("category") or "sights",
        bookable=False,
        name=(raw.get("displayName") or {}).get("text") or "Unnamed place",
        type=(raw.get("primaryTypeDisplayName") or {}).get("text") or "Place",
        rating=float(rating) if isinstance(rating, int | float) else None,
        review_count=review_count(raw.get("userRatingCount")),
        image_url=image,
        photo_credit=credit,
        summary=(raw.get("editorialSummary") or {}).get("text"),
        where=area(raw),
        status=status,
        open_now=open_now,
        price_level=level,
        price_label=None if level is None else ("Free" if level == 0 else "$" * level),
        price_amount=None if level is None else PRICE_ESTIMATES[level],
    )


def distance_km(a: dict[str, Any], b: dict[str, Any]) -> float:
    one, two = a.get("location") or {}, b.get("location") or {}
    try:
        lat1, lng1 = math.radians(one["latitude"]), math.radians(one["longitude"])
        lat2, lng2 = math.radians(two["latitude"]), math.radians(two["longitude"])
    except (KeyError, TypeError):
        return math.inf
    # Haversine distance on a 6371 km Earth.
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    )
    return 2 * 6371 * math.asin(math.sqrt(h))


def nearby_meta(activity: Activity) -> str:
    parts = [
        f"★ {activity.rating}" if activity.rating is not None else None,
        activity.type,
        activity.price_label,
    ]
    return " · ".join(part for part in parts if part)


def detail_from(entry: dict[str, Any], neighbours: list[dict[str, Any]], now: datetime):
    raw = entry["raw"]
    activity = activity_from(entry, now)
    name = activity.name
    closest = sorted(
        (n for n in neighbours if n["raw"].get("id") != raw.get("id")),
        key=lambda n: distance_km(raw, n["raw"]),
    )[:NEARBY_COUNT]
    nearby = []
    for neighbour in closest:
        other = activity_from(neighbour, now)
        nearby.append(NearbyActivity(id=other.id, name=other.name, meta=nearby_meta(other)))
    search = f"https://www.google.com/maps/search/?{urlencode({'api': 1, 'query': name})}"
    directions = "https://www.google.com/maps/dir/?" + urlencode(
        {"api": 1, "destination": name, "destination_place_id": raw.get("id", "")}
    )
    return ActivityDetail(
        **activity.model_dump(),
        hours=todays_hours(raw, now),
        # Google's one summary already shows under the name; an "About" repeating it adds nothing.
        about=None,
        address=raw.get("formattedAddress"),
        nearby=nearby,
        website_url=raw.get("websiteUri"),
        maps_url=raw.get("googleMapsUri") or search,
        directions_url=directions,
    )


# ------------------------------------------------------------------------------------ provider


class GoogleActivityProvider:
    def __init__(
        self,
        api_key: str,
        *,
        places: PlaceProvider,
        store: DiskStore | None = None,
        send: Send = send_with_httpx,
        download: Download = download_with_httpx,
        clock: Clock = time.monotonic,
        now: Callable[[], datetime] = lambda: datetime.now(UTC).replace(tzinfo=None),
    ):
        self._api_key = api_key
        self._places = places
        self._send = send
        self._download = download
        self._now = now
        self._store = store
        self._calls = CachedCalls(TtlCache(LIST_SECONDS, CACHE_SIZE, clock), store)
        self._photos = TtlCache(PHOTO_SECONDS, PHOTO_CACHE_SIZE, clock)
        self._limit = CallLimit(
            CALLS_PER_MINUTE, service="Google Places (things to do)", busy=BUSY, clock=clock
        )
        # Things saved before this went live (sample ids) still show.
        self._samples = MockActivityProvider()
        # Places whose lists were asked for since the server started.
        self._listed: set[str] = set()

    # -- the provider's methods

    async def list_for_place(self, place_id: str) -> list[Activity]:
        entries = await self._entries(place_id)
        now = self._now()
        return [activity_from(entry, now) for entry in entries]

    async def get_many(self, activity_ids: list[str]) -> list[Activity]:
        samples = [i for i in activity_ids if split_id(i)[0] == "sample"]
        found = await self._samples.get_many(samples) if samples else []
        now = self._now()
        for activity_id in activity_ids:
            source, google_id = split_id(activity_id)
            if source != "google":
                continue
            try:
                found.append(activity_from(await self._entry(google_id), now))
            except NotFound:
                pass  # Gone from Google: left out, as the contract says.
        return found

    async def detail(self, activity_id: str) -> ActivityDetail:
        source, google_id = split_id(activity_id)
        if source == "sample":
            return await self._samples.detail(activity_id)
        if source != "google":
            raise NotFound(NOT_FOUND)
        entry = await self._entry(google_id)
        neighbours = await self._entries(entry["placeId"]) if entry.get("placeId") else []
        return detail_from(entry, neighbours, self._now())

    async def photo(self, name: str) -> bytes:
        """The image for a Google photo name ("places/…/photos/…"), fetched once."""
        parts = name.split("/")
        if len(parts) != 4 or parts[0] != "places" or parts[2] != "photos":
            raise NotFound("We could not find that photo.")
        key = f"photo:{name}"
        cached = self._photos.get(key)
        if cached is not None:
            return cached
        stored = self._store.get_bytes(key) if self._store else None
        if stored is None:
            data = await self._call(
                "GET",
                PHOTO_URL.format(name=name),
                {"maxWidthPx": PHOTO_WIDTH, "skipHttpRedirect": "true"},
                None,
            )
            address = data.get("photoUri") if isinstance(data, dict) else None
            if not address:
                raise NotFound("We could not find that photo.")
            stored = await self._download(address)
            if self._store:
                self._store.put_bytes(key, stored)
        self._photos.put(key, stored)
        return stored

    # -- fetching

    async def _entries(self, place_id: str) -> list[dict[str, Any]]:
        """Every thing to do for a place, as cached entries: {category, placeId, raw}."""
        place = await self._places.get(place_id)  # NotFound passes on

        async def fetch() -> list[dict[str, Any]]:
            seen: set[str] = set()
            entries: list[dict[str, Any]] = []
            for category, query, kind, count in SEARCHES:
                body: dict[str, Any] = {
                    "textQuery": query.format(name=place.name),
                    "pageSize": count,
                }
                if kind:
                    body["includedType"] = kind
                if place.latitude is not None and place.longitude is not None:
                    body["locationBias"] = {
                        "circle": {
                            "center": {"latitude": place.latitude, "longitude": place.longitude},
                            "radius": SEARCH_RADIUS_METERS,
                        }
                    }
                data = await self._call("POST", SEARCH_URL, None, body, fields=SEARCH_FIELDS)
                for raw in data.get("places") or []:
                    if raw.get("id") and raw["id"] not in seen:
                        seen.add(raw["id"])
                        entries.append({"category": category, "placeId": place_id, "raw": raw})
            return entries

        entries = await self._calls.once(f"activities:{place_id}", fetch)
        self._listed.add(place_id)
        for entry in entries:
            self._calls.cache.put(f"activity:{entry['raw']['id']}", entry)
        return entries

    def _from_lists(self, google_id: str) -> dict[str, Any] | None:
        """The thing as listed for a place, from memory or the demo store, with its place.

        Opened straight from a trip after a restart, a thing's place isn't in memory yet: the
        lists already fetched (every sample place's, and any asked for since) still know it.
        """
        place_ids = {p["id"] for p in sample_data()["places"]} | self._listed
        for place_id in sorted(place_ids):
            key = f"activities:{place_id}"
            entries = self._calls.cache.get(key)
            if entries is None and self._store:
                entries = self._store.get(key)
            for entry in entries or []:
                if entry.get("raw", {}).get("id") == google_id:
                    return entry
        return None

    async def _entry(self, google_id: str) -> dict[str, Any]:
        """One thing to do: from a list already fetched, or from Google by id."""
        if not google_id or "/" in google_id:
            raise NotFound(NOT_FOUND)
        key = f"activity:{google_id}"
        known = self._calls.cache.get(key)
        if known is not None and known.get("placeId"):
            return known
        listed = self._from_lists(google_id)
        if listed is not None:
            self._calls.cache.put(key, listed)
            return listed
        if known is not None:
            return known

        async def fetch() -> dict[str, Any]:
            raw = await self._call(
                "GET",
                DETAILS_URL.format(place_id=quote(google_id)),
                None,
                None,
                fields=DETAIL_FIELDS,
                missing_is_not_found=True,
            )
            if not raw.get("id"):
                raise NotFound(NOT_FOUND)
            # Not from a list, so its place and category aren't known.
            return {"category": "sights", "placeId": None, "raw": raw}

        return await self._calls.once(key, fetch)

    async def _call(
        self,
        method: str,
        url: str,
        query: dict[str, Any] | None,
        body: Any,
        *,
        fields: str | None = None,
        missing_is_not_found: bool = False,
    ) -> Any:
        self._limit.take()
        headers = {"X-Goog-Api-Key": self._api_key}
        if fields:
            headers["X-Goog-FieldMask"] = fields
        status, data = await self._send(method, url, headers, query, body)
        if status == 200:
            return data if isinstance(data, dict) else {}
        reason = data.get("error", {}).get("status") if isinstance(data, dict) else None
        if missing_is_not_found and status in (400, 404):
            raise NotFound(NOT_FOUND)
        if status == 429 or reason == "RESOURCE_EXHAUSTED":
            logger.warning("Google Places (things to do): quota or rate limit reached.")
            raise UpstreamUnavailable(BUSY)
        logger.warning("Google Places (things to do) answered %s %s.", status, reason or "")
        raise UpstreamUnavailable(DOWN)
