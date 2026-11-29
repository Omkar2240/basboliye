import httpx
import pytest

from app.config import settings
from app.main import app
from app.modules.integrations.swiggy_mcp import enforce_link_integrity
from app.modules.recommendations.engine import rank_restaurants
from app.modules.recommendations.price_compare import merge_and_compare_restaurants
from app.schemas.food import ExtractedIntent, MenuItemOut, RestaurantOut


@pytest.mark.asyncio
async def test_health_uses_asia_mumbai():
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://testserver"
    ) as client:
        resp = await client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["app"] == "basboliye"
    assert body["time_context"]["timezone"] == "Asia/Mumbai"


@pytest.mark.asyncio
async def test_transcribe_without_sarvam_key_returns_503_no_fallback(monkeypatch):
    monkeypatch.setattr(settings, "sarvam_api_key", "")
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://testserver"
    ) as client:
        resp = await client.post(
            "/api/v1/transcribe",
            files={"file": ("test.wav", b"RIFF" + b"\x00" * 200, "audio/wav")},
        )
    assert resp.status_code == 503
    body = resp.json()
    assert body["code"] == "SERVICE_NOT_CONFIGURED"
    assert "SARVAM_API_KEY" in body["message"]


@pytest.mark.asyncio
async def test_extract_intent_without_supabase_returns_503_no_fallback(monkeypatch):
    monkeypatch.setattr(settings, "supabase_url", "")
    monkeypatch.setattr(settings, "supabase_service_role_key", "")
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://testserver"
    ) as client:
        resp = await client.post("/api/v1/intent/extract", json={"text": "Chicken biryani under 250"})
    assert resp.status_code == 503
    assert resp.json()["code"] == "SERVICE_NOT_CONFIGURED"


def test_enforce_link_integrity_never_fabricates_urls():
    r_no_link = RestaurantOut(
        id="non-numeric-id",
        name="Test Kitchen",
        is_open=False,
        ordering_link_status="",
        zomato_url="not-a-url",
        swiggy_url=None,
    )
    r_with_swiggy_id = RestaurantOut(
        id="1234775",
        name="Biryani Panda (Ad)",
        area="Pratap Nagar",
        city="Nagpur",
        is_open=True,
        ordering_link_status="",
    )
    cleaned = enforce_link_integrity([r_no_link, r_with_swiggy_id])
    assert cleaned[0].zomato_url is None
    assert cleaned[0].swiggy_url is None
    assert cleaned[0].status_label == "CLOSED"
    assert cleaned[0].ordering_link_status == "Ordering link unavailable."
    assert cleaned[1].name == "Biryani Panda"
    assert cleaned[1].status_label == "OPEN"
    assert cleaned[1].swiggy_url == "https://www.swiggy.com/city/nagpur/biryani-panda-pratap-nagar-rest1234775"


def test_rank_restaurants_prefers_open_and_budget_fit():
    prefs = ExtractedIntent(budget_inr=250, food_preference="veg", cuisine_preference=["South Indian"])
    closed_r = RestaurantOut(
        id="1",
        name="Closed Place",
        is_open=False,
        rating=4.9,
        cuisines=["South Indian"],
        ordering_link_status="Ordering link unavailable.",
    )
    open_r = RestaurantOut(
        id="2",
        name="Open Dosa",
        is_open=True,
        rating=4.3,
        cuisines=["South Indian"],
        menu_items=[MenuItemOut(id="m1", name="Masala Dosa", price_inr=120, veg_type="veg")],
        ordering_link_status="Ordering link unavailable.",
    )
    ranked = rank_restaurants([closed_r, open_r], prefs)
    assert ranked[0].id == "2"


def test_merge_and_compare_swiggy_vs_zomato_cheapest():
    swiggy_r = RestaurantOut(
        id="s1",
        name="Biryani Palace",
        swiggy_url="https://www.swiggy.com/restaurants/biryani-palace",
        menu_items=[MenuItemOut(id="m1", name="Chicken Biryani", price_inr=240)],
        ordering_link_status="Verified ordering link available.",
        data_source="swiggy_mcp",
    )
    zomato_r = RestaurantOut(
        id="z1",
        name="Biryani Palace",
        zomato_url="https://www.zomato.com/nagpur/biryani-palace",
        menu_items=[MenuItemOut(id="m2", name="Chicken Biryani", price_inr=210)],
        ordering_link_status="Verified ordering link available.",
        data_source="zomato_mcp",
    )
    merged = merge_and_compare_restaurants([swiggy_r], [zomato_r], [])
    assert len(merged) == 1
    item = merged[0].menu_items[0]
    assert item.swiggy_price_inr == 240
    assert item.zomato_price_inr == 210
    assert item.cheapest_platform == "zomato"
    assert item.savings_inr == 30
    assert item.price_inr == 210
    assert merged[0].swiggy_url is not None
    assert merged[0].zomato_url is not None
