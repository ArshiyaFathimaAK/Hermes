from fastapi.testclient import TestClient

from hermes_api.config import get_settings
from hermes_api.main import create_app

TUNNEL = "https://some-words-here.trycloudflare.com"


def allowed(origin: str) -> str | None:
    response = TestClient(create_app()).get("/health", headers={"Origin": origin})
    return response.headers.get("access-control-allow-origin")


def test_only_the_listed_origins_by_default():
    assert allowed("http://localhost:8081") == "http://localhost:8081"
    assert allowed(TUNNEL) is None


def test_a_pattern_lets_a_tunnel_address_in(monkeypatch):
    monkeypatch.setenv("CORS_ORIGIN_REGEX", r"https://.*\.trycloudflare\.com")
    get_settings.cache_clear()
    assert allowed(TUNNEL) == TUNNEL
    assert allowed("https://example.com") is None
