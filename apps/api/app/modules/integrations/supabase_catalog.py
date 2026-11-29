import logging
from pydantic import BaseModel, Field

from app.modules.context.session_store import get_supabase_client
from app.modules.integrations.swiggy_mcp import enforce_link_integrity
from app.modules.intent.extractor import get_inception_llm
from app.schemas.food import ExtractedIntent, MenuItemOut, RestaurantOut

logger = logging.getLogger("basboliye.supabase_catalog")


class DishSuggestionOutput(BaseModel):
    recommended_dishes: list[str] = Field(default_factory=list)
    summary: str | None = None


async def _suggest_dishes_for_catalog(
    prefs: ExtractedIntent,
    time_context: dict[str, str],
) -> tuple[list[str], str | None]:
    """Generate dish recommendations matching mood, cravings, budget, and Asia/Mumbai time."""
    try:
        llm = get_inception_llm().with_structured_output(DishSuggestionOutput)
        prompt = (
            f"Local time (Asia/Mumbai): {time_context['current_time_readable']} ({time_context['meal_window']}).\n"
            f"Preferences: {prefs.model_dump_json()}.\n"
            "Suggest 4 to 6 specific Indian dishes matching these preferences and budget in INR, "
            "plus a 1-sentence friendly summary."
        )
        res = await llm.ainvoke([("user", prompt)])
        parsed = res if isinstance(res, DishSuggestionOutput) else DishSuggestionOutput.model_validate(res)
        return parsed.recommended_dishes, parsed.summary
    except Exception as exc:
        logger.warning("Dish suggestion LLM call failed: %s", exc)
        return [], None


def _rows_to_restaurants(rows: list[dict], prefs: ExtractedIntent) -> list[RestaurantOut]:
    out: list[RestaurantOut] = []
    for row in rows:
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
                city=row.get("city"),
                menu_items=items,
                zomato_url=row.get("zomato_url") if row.get("zomato_verified") else None,
                swiggy_url=row.get("swiggy_url") if row.get("swiggy_verified") else None,
                ordering_link_status="Ordering link unavailable.",
                data_source=row.get("data_source") or "supabase",
            )
        )
    return enforce_link_integrity(out)


async def search_supabase_restaurants(
    prefs: ExtractedIntent,
    time_context: dict[str, str],
) -> tuple[list[str], list[RestaurantOut], str | None]:
    """Query verified restaurants & menus stored in Supabase PostgreSQL."""
    sb = get_supabase_client()
    rows: list[dict] = []

    if prefs.location:
        # Try matching area or city from the user's location string
        loc_tokens = [t.strip() for t in prefs.location.split(",") if t.strip()]
        for token in reversed(loc_tokens):
            resp = (
                sb.table("restaurants")
                .select("*, menu_items(*)")
                .or_(f"area.ilike.%{token}%,city.ilike.%{token}%")
                .limit(20)
                .execute()
            )
            if resp.data:
                rows = resp.data
                break

    if not rows:
        resp = sb.table("restaurants").select("*, menu_items(*)").limit(20).execute()
        rows = resp.data or []

    restaurants = _rows_to_restaurants(rows, prefs)
    dishes, summary = await _suggest_dishes_for_catalog(prefs, time_context)
    return dishes, restaurants, summary
