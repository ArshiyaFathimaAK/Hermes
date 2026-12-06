"""Fill the server's caches for a demo: things to do (and their photos) and lodging, for every
sample place, so people using the app during the demo never wait on Google or LiteAPI.

Run it against a running server, after setting DEMO_CACHE_DIR in server/.env so the answers are
also kept on disk and survive a restart:

    uv run python scripts/warm_demo_cache.py                  # the local server
    uv run python scripts/warm_demo_cache.py https://...      # a deployed one

It goes slowly enough to stay under the server's per-minute limits, and skips the waiting for
anything already cached, so running it again is quick. Lodging is warmed for the app's date
shortcuts ("This weekend", "Next weekend", "Start of next month") as they are today, so run it on
the day of the demo.
"""

import argparse
import sys
import time
from datetime import date, timedelta
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hermes_api.sample_data import sample_data  # noqa: E402

# A request slower than this went out to Google or LiteAPI; faster came from a cache.
FROM_CACHE_SECONDS = 0.1
# Pauses after a request that went out: under 60 a minute for Google, 30 for LiteAPI. One
# lodging request can make two LiteAPI calls (a hotel and its price), hence the longer pause.
GOOGLE_PAUSE = 1.1
LITEAPI_PAUSE = 4.2


def date_presets(today: date) -> list[tuple[str, date, date]]:
    """The app's shortcuts (hermes/src/features/dates/date-presets.ts)."""
    friday = today + timedelta(days=(4 - today.weekday()) % 7)
    next_month = (today.replace(day=1) + timedelta(days=32)).replace(day=1)
    return [
        ("This weekend", friday, friday + timedelta(days=2)),
        ("Next weekend", friday + timedelta(days=7), friday + timedelta(days=9)),
        ("Start of next month", next_month, next_month + timedelta(days=4)),
    ]


class Warmer:
    def __init__(self, base: str):
        self.client = httpx.Client(base_url=base.rstrip("/"), timeout=60)
        self.fetched = 0
        self.cached = 0
        self.failed: list[str] = []

    def get(self, path: str, pause: float, **params) -> httpx.Response | None:
        started = time.monotonic()
        try:
            response = self.client.get(path, params=params or None)
            if response.status_code == 503 and "busy" in response.text:
                # The server's per-minute limit: wait for it to reset, then try once more.
                time.sleep(61)
                started = time.monotonic()
                response = self.client.get(path, params=params or None)
        except httpx.HTTPError as error:
            self.failed.append(f"{path}: {error}")
            return None
        took = time.monotonic() - started
        if response.status_code != 200:
            self.failed.append(f"{path}: HTTP {response.status_code} {response.text[:120]}")
        if took > FROM_CACHE_SECONDS:
            self.fetched += 1
            time.sleep(pause)
        else:
            self.cached += 1
        return response if response.status_code == 200 else None


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("server", nargs="?", default="http://localhost:8000")
    parser.add_argument("--no-stays", action="store_true", help="only things to do")
    parser.add_argument("--no-stay-details", action="store_true", help="skip each hotel's page")
    parser.add_argument("--only", nargs="*", help="place ids, e.g. kyoto lisbon")
    args = parser.parse_args()

    warmer = Warmer(args.server)
    health = warmer.get("/health", 0)
    if health is None:
        sys.exit(f"The server at {args.server} is not answering. Start it first.")

    places = [p for p in sample_data()["places"] if not args.only or p["id"] in args.only]
    for place in places:
        place_id = place["id"]
        listed = warmer.get(f"/places/{place_id}/activities", GOOGLE_PAUSE)
        things = listed.json() if listed else []
        photos = [t["imageUrl"] for t in things if t.get("imageUrl", "").startswith("/")]
        for photo in photos:
            warmer.get(photo, GOOGLE_PAUSE)
        line = f"{place['name']:<12} {len(things):>2} things to do, {len(photos):>2} photos"

        if not args.no_stays:
            hotels: set[str] = set()
            for _, start, end in date_presets(date.today()):
                stays = warmer.get(
                    f"/places/{place_id}/stays",
                    LITEAPI_PAUSE,
                    checkIn=start.isoformat(),
                    checkOut=end.isoformat(),
                )
                hotels.update(s["id"] for s in (stays.json() if stays else []))
                if not args.no_stay_details:
                    for stay_id in sorted(hotels):
                        warmer.get(
                            f"/stays/{stay_id}",
                            LITEAPI_PAUSE,
                            checkIn=start.isoformat(),
                            checkOut=end.isoformat(),
                        )
            line += f", {len(hotels):>2} hotels"
        print(line, flush=True)

    print(f"\n{warmer.fetched} fetched, {warmer.cached} already cached.")
    if warmer.failed:
        print(f"{len(warmer.failed)} failed:")
        for failure in warmer.failed:
            print("  " + failure)
        sys.exit(1)


if __name__ == "__main__":
    main()
