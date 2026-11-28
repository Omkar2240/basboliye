from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.config import settings


def get_mumbai_tz() -> timezone | ZoneInfo:
    """Return Asia/Mumbai timezone, falling back to fixed IST (+05:30) if tzdata lacks the alias."""
    try:
        return ZoneInfo(settings.app_timezone)
    except ZoneInfoNotFoundError:
        return timezone(timedelta(hours=5, minutes=30), name="Asia/Mumbai")


def get_current_time_context() -> dict[str, str]:
    """Return current Asia/Mumbai ISO timestamp and inferred meal window."""
    now = datetime.now(get_mumbai_tz())
    hour = now.hour

    if 5 <= hour < 11:
        meal_window = "breakfast"
    elif 11 <= hour < 16:
        meal_window = "lunch"
    elif 16 <= hour < 19:
        meal_window = "snacks"
    elif 19 <= hour < 23:
        meal_window = "dinner"
    else:
        meal_window = "late_night"

    return {
        "timezone": "Asia/Mumbai",
        "current_time_iso": now.isoformat(),
        "current_time_readable": now.strftime("%I:%M %p"),
        "meal_window": meal_window,
    }
