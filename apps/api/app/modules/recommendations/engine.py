from app.schemas.food import ExtractedIntent, RestaurantOut


def _score_restaurant(restaurant: RestaurantOut, prefs: ExtractedIntent) -> tuple[int, float]:
    """Rank open restaurants first, then by budget fit, dietary match, and rating."""
    open_rank = 1 if restaurant.is_open is True else (0 if restaurant.is_open is None else -1)
    score = 0.0

    if restaurant.rating is not None:
        score += restaurant.rating * 10

    if prefs.cuisine_preference:
        wanted = {c.lower() for c in prefs.cuisine_preference}
        cuisines_lower = {c.lower() for c in restaurant.cuisines}
        if wanted & cuisines_lower:
            score += 20

    if prefs.budget_inr is not None and restaurant.menu_items:
        affordable_items = [
            item for item in restaurant.menu_items
            if item.price_inr is not None and item.price_inr <= prefs.budget_inr
        ]
        if affordable_items:
            score += 15 + min(len(affordable_items), 5)

    if prefs.food_preference == "veg" and restaurant.menu_items:
        veg_items = [item for item in restaurant.menu_items if item.veg_type in ("veg", "vegan")]
        if veg_items:
            score += 10

    return (open_rank, score)


def rank_restaurants(restaurants: list[RestaurantOut], prefs: ExtractedIntent) -> list[RestaurantOut]:
    """Sort real restaurants by availability, preference fit, and rating without fabricating entries."""
    return sorted(restaurants, key=lambda r: _score_restaurant(r, prefs), reverse=True)
