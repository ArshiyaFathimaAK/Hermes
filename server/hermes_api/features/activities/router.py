from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response

from .models import Activity, ActivityDetail
from .provider import ActivityProvider, get_activity_provider

router = APIRouter(tags=["activities"])
Provider = Annotated[ActivityProvider, Depends(get_activity_provider)]

# Choose now, so the server says at startup when things to do run on sample data (no key).
get_activity_provider()


@router.get("/places/{place_id}/activities", response_model_exclude_none=True)
async def list_for_place(place_id: str, provider: Provider) -> list[Activity]:
    return await provider.list_for_place(place_id)


@router.get("/activities", response_model_exclude_none=True)
async def get_many(
    provider: Provider,
    ids: Annotated[str, Query(description="Comma-separated activity ids")] = "",
) -> list[Activity]:
    return await provider.get_many([i for i in ids.split(",") if i][:100])


# Before /activities/{activity_id}: photo names have slashes ("places/…/photos/…").
@router.get("/activities/photos/{name:path}", response_class=Response)
async def photo(name: str, provider: Provider) -> Response:
    """A thing to do's photo, through this server so the app never needs the key."""
    return Response(
        await provider.photo(name),
        media_type="image/jpeg",
        headers={"Cache-Control": "public, max-age=86400"},
    )


@router.get("/activities/{activity_id}", response_model_exclude_none=True)
async def detail(activity_id: str, provider: Provider) -> ActivityDetail:
    return await provider.detail(activity_id)
