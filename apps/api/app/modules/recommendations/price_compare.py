import re

from app.schemas.food import MenuItemOut, RestaurantOut


def _norm(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()


def _merge_menu_items(existing: list[MenuItemOut], incoming: list[MenuItemOut], source: str) -> list[MenuItemOut]:
    by_name: dict[str, MenuItemOut] = {_norm(m.name): m for m in existing}

    for item in incoming:
        key = _norm(item.name)
        if key in by_name:
            target = by_name[key]
            if source == "swiggy" and item.price_inr is not None:
                target.swiggy_price_inr = item.price_inr
            elif source == "zomato" and item.price_inr is not None:
                target.zomato_price_inr = item.price_inr
            else:
                if item.swiggy_price_inr is not None:
                    target.swiggy_price_inr = item.swiggy_price_inr
                if item.zomato_price_inr is not None:
                    target.zomato_price_inr = item.zomato_price_inr

            if target.swiggy_price_inr is not None and target.zomato_price_inr is not None:
                if target.swiggy_price_inr < target.zomato_price_inr:
                    target.cheapest_platform = "swiggy"
                    target.savings_inr = target.zomato_price_inr - target.swiggy_price_inr
                    target.price_inr = target.swiggy_price_inr
                elif target.zomato_price_inr < target.swiggy_price_inr:
                    target.cheapest_platform = "zomato"
                    target.savings_inr = target.swiggy_price_inr - target.zomato_price_inr
                    target.price_inr = target.zomato_price_inr
                else:
                    target.cheapest_platform = "tie"
                    target.savings_inr = 0
                    target.price_inr = target.swiggy_price_inr
        else:
            if source == "swiggy" and item.price_inr is not None:
                item.swiggy_price_inr = item.price_inr
            elif source == "zomato" and item.price_inr is not None:
                item.zomato_price_inr = item.price_inr
            by_name[key] = item

    return list(by_name.values())


def merge_and_compare_restaurants(
    swiggy_list: list[RestaurantOut],
    zomato_list: list[RestaurantOut],
    google_list: list[RestaurantOut],
) -> list[RestaurantOut]:
    """Merge restaurants across Swiggy, Zomato, and Google Places and compare dish prices."""
    merged: dict[str, RestaurantOut] = {}

    def _upsert(r: RestaurantOut, source_tag: str) -> None:
        key = _norm(r.name)
        if key not in merged:
            if source_tag == "swiggy":
                for m in r.menu_items:
                    if m.price_inr is not None and m.swiggy_price_inr is None:
                        m.swiggy_price_inr = m.price_inr
            elif source_tag == "zomato":
                for m in r.menu_items:
                    if m.price_inr is not None and m.zomato_price_inr is None:
                        m.zomato_price_inr = m.price_inr
            merged[key] = r
            return

        cur = merged[key]
        cur.image_url = cur.image_url or r.image_url
        cur.rating = cur.rating if cur.rating is not None else r.rating
        cur.distance_km = cur.distance_km if cur.distance_km is not None else r.distance_km
        cur.area = cur.area or r.area
        cur.swiggy_url = cur.swiggy_url or r.swiggy_url
        cur.zomato_url = cur.zomato_url or r.zomato_url
        cur.google_maps_url = cur.google_maps_url or r.google_maps_url
        if cur.is_open is None and r.is_open is not None:
            cur.is_open = r.is_open
            cur.status_label = r.status_label
        cur.cuisines = list(dict.fromkeys([*cur.cuisines, *r.cuisines]))
        cur.menu_items = _merge_menu_items(cur.menu_items, r.menu_items, source_tag)

        sources = set(cur.data_source.split("+"))
        sources.add(r.data_source)
        cur.data_source = "+".join(sorted(sources))

    for r in swiggy_list:
        _upsert(r, "swiggy")
    for r in zomato_list:
        _upsert(r, "zomato")
    for r in google_list:
        _upsert(r, "google")

    return list(merged.values())
