import logging

import httpx

from app.config import settings

logger = logging.getLogger("basboliye.google_cse")

GOOGLE_CSE_URL = "https://www.googleapis.com/customsearch/v1"


async def lookup_ordering_links_via_google(
    restaurant_name: str,
    area: str | None = None,
) -> tuple[str | None, str | None]:
    """Use Google Custom Search JSON API to find verified Swiggy/Zomato restaurant URLs when missing."""
    cse_key = settings.google_cse_api_key.strip()
    cse_cx = settings.google_cse_cx.strip()
    if not cse_key or not cse_cx:
        return None, None

    location_hint = area or ""
    swiggy_url: str | None = None
    zomato_url: str | None = None

    async with httpx.AsyncClient(timeout=10.0) as client:
        for domain, target in (("swiggy.com", "swiggy"), ("zomato.com", "zomato")):
            q = f'site:{domain} "{restaurant_name}" {location_hint}'.strip()
            try:
                resp = await client.get(
                    GOOGLE_CSE_URL,
                    params={"key": cse_key, "cx": cse_cx, "q": q, "num": 3},
                )
                if resp.status_code >= 400:
                    continue
                items = resp.json().get("items") or []
                for item in items:
                    link = item.get("link") or ""
                    if link.startswith("https://") and domain in link:
                        if target == "swiggy" and not swiggy_url:
                            swiggy_url = link
                        elif target == "zomato" and not zomato_url:
                            zomato_url = link
                        break
            except Exception as exc:
                logger.warning("Google CSE lookup failed for %s (%s): %s", restaurant_name, domain, exc)

    return swiggy_url, zomato_url
