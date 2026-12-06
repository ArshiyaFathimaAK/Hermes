"""Things to do on Google Places, with made-up Google-shaped answers: no network, no key."""

import asyncio
from datetime import datetime

import pytest

from hermes_api.errors import NotFound, UpstreamUnavailable
from hermes_api.features.activities import live
from hermes_api.features.activities.live import GoogleActivityProvider
from hermes_api.features.activities.provider import get_activity_provider
from hermes_api.features.places.mock import MockPlaceProvider
from hermes_api.request_cache import DiskStore

NINE_TO_FIVE = {
    "periods": [
        {"open": {"day": d, "hour": 9, "minute": 0}, "close": {"day": d, "hour": 17, "minute": 0}}
        for d in range(7)
    ],
    "weekdayDescriptions": [
        f"{day}: 9:00 AM – 5:00 PM"
        for day in ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    ],
}


def place(n: int, **extra):
    return {
        "id": f"G{n}",
        "displayName": {"text": f"Place {n}"},
        "primaryTypeDisplayName": {"text": "Temple"},
        "rating": 4.5,
        "userRatingCount": 72811,
        "shortFormattedAddress": f"{n} Some Street, Kita Ward, Kyoto",
        "formattedAddress": f"{n} Some Street, Kita Ward, Kyoto 603-8361, Japan",
        "utcOffsetMinutes": 540,
        "location": {"latitude": 35.0 + n / 100, "longitude": 135.7},
        "photos": [
            {
                "name": f"places/G{n}/photos/P{n}",
                "authorAttributions": [{"displayName": "A. Photographer"}],
            }
        ],
        "googleMapsUri": f"https://maps.google.com/?cid={n}",
        **extra,
    }


SIGHTS = [
    place(1, editorialSummary={"text": "Golden temple."}, regularOpeningHours=NINE_TO_FIVE),
    place(2),
]
FOOD = [place(3, priceLevel="PRICE_LEVEL_EXPENSIVE"), place(1)]  # Place 1 again: shown once.
TOURS = [place(4)]
# 2027-01-12 03:00 UTC is 12:00 in Kyoto (UTC+9), a Tuesday.
NOON_IN_KYOTO = datetime(2027, 1, 12, 3, 0)


class FakeGoogle:
    def __init__(self, status=200):
        self.status = status
        self.calls = []

    async def __call__(self, method, url, headers, query, body):
        self.calls.append((method, url, headers, query, body))
        if self.status != 200:
            return self.status, {"error": {"status": "RESOURCE_EXHAUSTED"}}
        if url.endswith("/media"):
            return 200, {"photoUri": "https://photos.example/1.jpg"}
        if method == "GET":
            return 200, place(9)
        query_text = body["textQuery"]
        found = SIGHTS if "sights" in query_text else FOOD if "restaurants" in query_text else TOURS
        return 200, {"places": found}


class Clock:
    now = 1000.0

    def __call__(self):
        return self.now


def provider(google=None, store=None, downloads=None):
    async def download(url):
        if downloads is not None:
            downloads.append(url)
        return b"jpeg-bytes"

    return GoogleActivityProvider(
        "test-key",
        places=MockPlaceProvider(),
        store=store,
        send=google or FakeGoogle(),
        download=download,
        clock=Clock(),
        now=lambda: NOON_IN_KYOTO,
    )


def run(coroutine):
    return asyncio.run(coroutine)


def test_lists_sights_food_and_tours_once_each():
    things = run(provider().list_for_place("kyoto"))
    assert [(t.id, t.category) for t in things] == [
        ("google:G1", "sights"),
        ("google:G2", "sights"),
        ("google:G3", "food"),
        ("google:G4", "tours"),
    ]


def test_maps_what_google_knows_and_hides_the_rest():
    first, second, food, _ = run(provider().list_for_place("kyoto"))
    assert (first.name, first.type, first.rating, first.review_count) == (
        "Place 1",
        "Temple",
        4.5,
        "73k",
    )
    assert first.summary == "Golden temple."
    assert first.where == "Kita Ward, Kyoto"
    assert (first.status, first.open_now) == ("Open now", True)
    assert first.image_url == "/activities/photos/places/G1/photos/P1"
    assert first.photo_credit == "Photo: A. Photographer"
    assert (food.price_level, food.price_label) == (3, "$$$")
    # The trip cost adds up a rough per-person estimate from the price level.
    assert food.price_amount == live.PRICE_ESTIMATES[3] == 60
    # No hours, summary or price from Google: nothing is made up.
    assert (second.status, second.open_now, second.summary) == ("Hours not listed", False, None)
    assert second.price_level is None and second.price_amount is None and second.duration is None


def test_searches_near_the_place_with_the_key_in_a_header():
    google = FakeGoogle()
    run(provider(google).list_for_place("kyoto"))
    assert len(google.calls) == 3
    method, url, headers, _, body = google.calls[0]
    assert method == "POST" and "test-key" not in url
    assert headers["X-Goog-Api-Key"] == "test-key"
    assert "places.displayName" in headers["X-Goog-FieldMask"]
    assert body["textQuery"] == "top sights in Kyoto"
    assert body["locationBias"]["circle"]["center"] == {"latitude": 35.01, "longitude": 135.77}


def test_a_place_is_asked_for_once_and_details_need_no_more_calls():
    google = FakeGoogle()
    things = provider(google)
    run(things.list_for_place("kyoto"))
    run(things.list_for_place("kyoto"))
    detail = run(things.detail("google:G1"))
    run(things.get_many(["google:G1", "google:G3"]))
    assert len(google.calls) == 3
    assert detail.hours == "9:00 AM – 5:00 PM"
    assert detail.summary == "Golden temple." and detail.about is None  # Not shown twice.
    assert detail.address.endswith("Japan")
    assert detail.maps_url == "https://maps.google.com/?cid=1"
    assert "destination_place_id=G1" in detail.directions_url
    # The closest others from the same place, nearest first.
    assert [n.id for n in detail.nearby] == ["google:G2", "google:G3", "google:G4"]
    assert detail.nearby[1].meta == "★ 4.5 · Temple · $$$"


def test_open_now_follows_the_time_where_the_place_is():
    things = provider()
    things._now = lambda: datetime(2027, 1, 12, 10, 0)  # 19:00 in Kyoto
    first = run(things.list_for_place("kyoto"))[0]
    assert (first.status, first.open_now) == ("Closed now", False)


def test_a_thing_not_listed_yet_is_fetched_by_id():
    google = FakeGoogle()
    detail = run(provider(google).detail("google:G9"))
    assert detail.name == "Place 9"
    assert google.calls[0][0] == "GET" and google.calls[0][1].endswith("/places/G9")


def test_sample_things_still_open():
    google = FakeGoogle()
    assert run(provider(google).detail("fushimi-inari")).name == "Fushimi Inari Taisha"
    assert google.calls == []


@pytest.mark.parametrize("activity_id", ["viator:1", "google:a/b"])
def test_ids_from_elsewhere_are_not_found(activity_id):
    with pytest.raises(NotFound):
        run(provider().detail(activity_id))


def test_google_running_out_shows_busy():
    with pytest.raises(UpstreamUnavailable, match="busy"):
        run(provider(FakeGoogle(status=429)).list_for_place("kyoto"))


def test_photos_are_fetched_once_through_the_server():
    google, downloads = FakeGoogle(), []
    things = provider(google, downloads=downloads)
    assert run(things.photo("places/G1/photos/P1")) == b"jpeg-bytes"
    assert run(things.photo("places/G1/photos/P1")) == b"jpeg-bytes"
    assert downloads == ["https://photos.example/1.jpg"]
    _, url, _, query, _ = google.calls[0]
    assert url.endswith("places/G1/photos/P1/media") and query["skipHttpRedirect"] == "true"


@pytest.mark.parametrize("name", ["../secret", "places/G1", "foo/G1/photos/P1"])
def test_only_photo_names_are_accepted(name):
    with pytest.raises(NotFound):
        run(provider().photo(name))


def test_the_demo_store_survives_a_restart(tmp_path):
    first_google = FakeGoogle()
    before = provider(first_google, store=DiskStore(tmp_path))
    listed = run(before.list_for_place("kyoto"))
    run(before.photo("places/G1/photos/P1"))

    # A new provider, as after a restart: everything comes from disk, nothing from Google.
    second_google, downloads = FakeGoogle(), []
    after = provider(second_google, store=DiskStore(tmp_path), downloads=downloads)
    assert [t.id for t in run(after.list_for_place("kyoto"))] == [t.id for t in listed]
    assert run(after.photo("places/G1/photos/P1")) == b"jpeg-bytes"
    assert second_google.calls == [] and downloads == []


def test_without_the_demo_setting_nothing_is_written(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    run(provider().list_for_place("kyoto"))
    assert list(tmp_path.iterdir()) == []


def test_without_a_key_things_to_do_use_sample_data(client):
    assert client.get("/places/kyoto/activities").json()[0]["id"] == "fushimi-inari"
    assert get_activity_provider().__class__.__name__ == "MockActivityProvider"


def test_the_photo_route_serves_the_image(app, client):
    app.dependency_overrides[get_activity_provider] = lambda: provider()
    response = client.get("/activities/photos/places/G1/photos/P1")
    assert response.status_code == 200
    assert response.content == b"jpeg-bytes"
    assert response.headers["content-type"] == "image/jpeg"


def test_the_list_route_leaves_out_unknowns(app, client):
    app.dependency_overrides[get_activity_provider] = lambda: provider()
    second = client.get("/places/kyoto/activities").json()[1]
    assert "summary" not in second and "priceLevel" not in second
    assert live.review_count(1234) == "1.2k" and live.review_count(87) == "87"


def test_a_thing_opened_from_a_trip_after_a_restart_keeps_its_place(tmp_path):
    before = provider(store=DiskStore(tmp_path))
    run(before.list_for_place("kyoto"))

    # A restart: nothing in memory. Opening a thing straight away (as from a trip) still knows
    # its place, from the stored list, and asks Google nothing.
    google = FakeGoogle()
    after = provider(google, store=DiskStore(tmp_path))
    detail = run(after.detail("google:G3"))
    assert detail.place_id == "kyoto" and detail.category == "food"
    assert detail.nearby  # "Close by" works too: it needs the place.
    assert google.calls == []
