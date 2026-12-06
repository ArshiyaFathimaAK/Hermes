"""UC-06 View Destination: things to do. Filtering (UC-05) happens in the app.

Live things to do come from Google Places when GOOGLE_PLACES_API_KEY is set in .env, and the
sample data otherwise, so everyone can run the server without the key.
"""

import logging
from functools import lru_cache
from typing import Protocol

from ...config import get_settings
from .models import Activity, ActivityDetail

logger = logging.getLogger(__name__)


class ActivityProvider(Protocol):
    async def list_for_place(self, place_id: str) -> list[Activity]: ...

    async def get_many(self, activity_ids: list[str]) -> list[Activity]:
        """Unknown ids are left out, not an error: saved things can disappear."""
        ...

    async def detail(self, activity_id: str) -> ActivityDetail:
        """Raises NotFound for an unknown id."""
        ...

    async def photo(self, name: str) -> bytes:
        """The image behind an Activity's imageUrl. Raises NotFound for an unknown one."""
        ...


@lru_cache
def get_activity_provider() -> ActivityProvider:
    """One provider for the whole server, so every request shares its cache and call limit."""
    api_key = get_settings().google_places_api_key
    if api_key:
        from ...request_cache import demo_store
        from ..places.provider import get_place_provider
        from .live import GoogleActivityProvider

        return GoogleActivityProvider(
            api_key, places=get_place_provider(), store=demo_store("activities")
        )

    from .mock import MockActivityProvider

    logger.warning("GOOGLE_PLACES_API_KEY is not set in server/.env: things to do use sample data.")
    return MockActivityProvider()
