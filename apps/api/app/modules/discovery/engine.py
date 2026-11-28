import asyncio
import logging
import re
from typing import Any

import httpx
from pydantic import BaseModel, Field

from app.config import settings
from app.errors import ExternalProviderError, ServiceConfigError
from app.modules.context.session_store import get_supabase_client
from app.modules.intent.extractor import get_inception_llm
from app.schemas.food import ExtractedIntent, MenuItemOut, RestaurantOut

logger = logging.getLogger("basboliye.discovery")

GOOGLE_CSE_URL = "https://www.googleapis.com/customsearch/v1"


class DishSuggestionOutput(BaseModel):
    recommended_dishes: list[str] = Field(default_factory=list)
    summary: str | None = None


def enforce_link_integrity(restaurants: list[RestaurantOut]) -> list[RestaurantOut]:
    """Ensure ordering_link_status accurately reflects verified URLs without fabricating links."""
    cleaned: list[RestaurantOut] = []
    for r in restaurants:
        has_swiggy = bool(r.swiggy_url and r.swiggy_url.startswith("https://"))
        has_zomato = bool(r.zomato_url and r.zomato_url.startswith("https://"))
        r.swiggy_url = r.swiggy_url if has_swiggy else None
        r.zomato_url = r.zomato_url if has_zomato else None
        if r.is_open is True:
            r.status_label = "OPEN"
        elif r.is_open is False:
            r.status_label = "CLOSED"
        else:
            r.status_label = "UNKNOWN"

        if has_swiggy or has_zomato:
            r.ordering_link_status = "Verified ordering link available."
        else:
            r.ordering_link_status = "Ordering link unavailable."
        cleaned.append(r)
    return cleaned


def _clean_restaurant_title(title: str) -> str:
    """Extract clean restaurant name from Swiggy/Zomato search result titles."""
    cleaned = re.sub(r"\s*[-|–|:]\s*(Order Online|Menu|Swiggy|Zomato|Home Delivery|Reviews).*$", "", title, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*\|\s*.*$", "", cleaned)
    return cleaned.strip() or title.strip()


def _extract_image_from_cse_item(item: dict[str, Any]) -> str | None:
    pagemap = item.get("pagemap") or {}
    cse_images = pagemap.get("cse_image") or []
    if cse_images and isinstance(cse_images[0], dict):
        src = cse_images[0].get("src")
        if isinstance(src, str) and src.startswith("https://"):
            return src
    metatags = pagemap.get("metatags") or []
    if metatags and isinstance(metatags[0], dict):
        og_img = metatags[0].get("og:image")
        if isinstance(og_img, str) and og_img.startswith("https://"):
            return og_img
    thumbnails = pagemap.get("cse_thumbnail") or []
    if thumbnails and isinstance(thumbnails[0], dict):
        src = thumbnails[0].get("src")
        if isinstance(src, str) and src.startswith("https://"):
            return src
    return None


def _extract_rating_from_text(text: str) -> float | None:
    match = re.search(r"\b([34]\.\d|5\.0)\s*(?:/5|★|stars?|rating)\b", text, flags=re.IGNORECASE)
    if match:
        try:
            return float(match.group(1))
        except ValueError:
            return None
    return None


async def _suggest_dishes_with_ai(
    prefs: ExtractedIntent,
    time_context: dict[str, str],
) -> tuple[list[str], str | None]:
    """Recommend Indian dishes matching mood, cravings, budget, and Asia/Mumbai time."""
    llm = get_inception_llm().with_structured_output(DishSuggestionOutput)
    prompt = (
        f"Local time (Asia/Mumbai): {time_context['current_time_readable']} ({time_context['meal_window']}).\n"
        f"Preferences: {prefs.model_dump_json()}.\n"
        "Suggest 4 to 6 real, specific Indian dishes that match these exact preferences, "
        "cravings, mood, hunger level, and budget in INR, plus a 1-sentence friendly summary."
    )
    try:
        res = await llm.ainvoke([("user", prompt)])
        parsed = res if isinstance(res, DishSuggestionOutput) else DishSuggestionOutput.model_validate(res)
        return parsed.recommended_dishes, parsed.summary
    except Exception as exc:
        logger.warning("Dish suggestion LLM call failed: %s", exc)
        return [], None


async def _search_google_cse_restaurants(
    prefs: ExtractedIntent,
    recommended_dishes: list[str],
) -> list[RestaurantOut]:
    """Query Google Custom Search API across swiggy.com and zomato.com for real restaurants, images, and links."""
    cse_key = settings.google_cse_api_key.strip()
    cse_cx = settings.google_cse_cx.strip()
    if not cse_key or not cse_cx:
        raise ServiceConfigError("Google Custom Search", "GOOGLE_CSE_API_KEY / GOOGLE_CSE_CX")

    search_terms: list[str] = []
    if prefs.food_preference == "veg":
        search_terms.append("veg")
    if prefs.cuisine_preference:
        search_terms.extend(prefs.cuisine_preference[:2])
    elif recommended_dishes:
        search_terms.append(recommended_dishes[0])
    elif prefs.cravings:
        search_terms.extend(prefs.cravings[:2])
    else:
        search_terms.append("restaurant")

    location_str = prefs.location or "India"
    query_core = " ".join(search_terms)

    by_name: dict[str, RestaurantOut] = {}

    async with httpx.AsyncClient(timeout=15.0) as client:
        for domain, platform in (("swiggy.com", "swiggy"), ("zomato.com", "zomato")):
            q = f'site:{domain} {query_core} {location_str}'.strip()
            resp = await client.get(
                GOOGLE_CSE_URL,
                params={"key": cse_key, "cx": cse_cx, "q": q, "num": 8},
            )
            if resp.status_code >= 400:
                logger.error("Google CSE error (%s): %s", resp.status_code, resp.text)
                raise ExternalProviderError("Google Custom Search", f"HTTP {resp.status_code}: {resp.text[:250]}")

            items = resp.json().get("items") or []
            logger.info("Google CSE (%s) q=%r returned %d items", domain, q, len(items))
            for idx, item in enumerate(items):
                link = item.get("link") or ""
                if not link.startswith("https://") or domain not in link:
                    continue
                raw_title = item.get("title") or ""
                name = _clean_restaurant_title(raw_title)
                if not name:
                    continue

                snippet = item.get("snippet") or ""
                img = _extract_image_from_cse_item(item)
                rating = _extract_rating_from_text(f"{raw_title} {snippet}")
                norm_key = re.sub(r"[^a-z0-9]+", " ", name.lower()).strip()

                if norm_key in by_name:
                    cur = by_name[norm_key]
                    cur.image_url = cur.image_url or img
                    cur.rating = cur.rating if cur.rating is not None else rating
                    if platform == "swiggy":
                        cur.swiggy_url = cur.swiggy_url or link
                    else:
                        cur.zomato_url = cur.zomato_url or link
                    sources = set(cur.data_source.split("+"))
                    sources.add(f"google_cse_{platform}")
                    cur.data_source = "+".join(sorted(sources))
                else:
                    by_name[norm_key] = RestaurantOut(
                        id=f"cse_{platform}_{idx}_{abs(hash(link)) % 100000}",
                        name=name,
                        image_url=img,
                        rating=rating,
                        cuisines=prefs.cuisine_preference[:3] if prefs.cuisine_preference else [],
                        is_open=None,
                        status_label="UNKNOWN",
                        area=prefs.location,
                        swiggy_url=link if platform == "swiggy" else None,
                        zomato_url=link if platform == "zomato" else None,
                        ordering_link_status="Verified ordering link available.",
                        data_source=f"google_cse_{platform}",
                    )

    return list(by_name.values())


def _fetch_supabase_restaurants(prefs: ExtractedIntent) -> list[RestaurantOut]:
    """Query real verified restaurants & menus stored in Supabase PostgreSQL."""
    sb = get_supabase_client()
    query = sb.table("restaurants").select("*, menu_items(*)")
    if prefs.location:
        query = query.ilike("area", f"%{prefs.location}%")
    resp = query.limit(20).execute()

    out: list[RestaurantOut] = []
    for row in resp.data or []:
        items: list[MenuItemOut] = []
        for m in row.get("menu_items") or []:
            if prefs.budget_inr is not None and m.get("price_inr") and m["price_inr"] > prefs.budget_inr:
                continue
            if prefs.food_preference == "veg" and m.get("veg_type") not in ("veg", "vegan", None):
                continue
            items.append(
                MenuItemOut(
                    id=str(m["id"]),
                    name=m["name"],
                    description=m.get("description"),
                    image_url=m.get("image_url"),
                    price_inr=m.get("price_inr"),
                    veg_type=m.get("veg_type"),
                    tags=m.get("tags") or [],
                    is_available=m.get("is_available", True),
                )
            )
        out.append(
            RestaurantOut(
                id=str(row["id"]),
                name=row["name"],
                image_url=row.get("image_url"),
                rating=float(row["rating"]) if row.get("rating") is not None else None,
                cuisines=row.get("cuisines") or [],
                is_open=row.get("is_open"),
                area=row.get("area"),
                menu_items=items,
                zomato_url=row.get("zomato_url") if row.get("zomato_verified") else None,
                swiggy_url=row.get("swiggy_url") if row.get("swiggy_verified") else None,
                ordering_link_status="Ordering link unavailable.",
                data_source=row.get("data_source") or "supabase",
            )
        )
    return out


async def discover_restaurants(
    prefs: ExtractedIntent,
    time_context: dict[str, str],
    latitude: float | None = None,
    longitude: float | None = None,
) -> tuple[list[str], list[RestaurantOut], str | None, list[str]]:
    """Run basboliye discovery: AI dish suggestions + Google CSE (Swiggy/Zomato + images) + Supabase."""
    notices: list[str] = []
    recommended_dishes, summary = await _suggest_dishes_with_ai(prefs, time_context)

    cse_task = _search_google_cse_restaurants(prefs, recommended_dishes)
    sb_restaurants = _fetch_supabase_restaurants(prefs)
    cse_restaurants = await cse_task

    combined = [*sb_restaurants, *cse_restaurants]
    return recommended_dishes, enforce_link_integrity(combined), summary, notices
