from datetime import datetime, timezone
from typing import TYPE_CHECKING

from app.config import settings
from app.errors import ExternalProviderError, ServiceConfigError
from app.schemas.food import ExtractedIntent

if TYPE_CHECKING:
    from supabase import Client


def get_supabase_client() -> "Client":
    """Create a Supabase client; raises ServiceConfigError if credentials are missing."""
    from supabase import create_client

    url = settings.supabase_url.strip()
    key = settings.supabase_service_role_key.strip()
    if not url or not key:
        raise ServiceConfigError("Supabase Database", "SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY")
    return create_client(url, key)


def create_or_get_session(session_id: str | None) -> tuple[str, ExtractedIntent | None]:
    """Fetch an existing session from Supabase or create a new one."""
    sb = get_supabase_client()
    try:
        if session_id:
            resp = sb.table("user_sessions").select("*").eq("id", session_id).limit(1).execute()
            if resp.data:
                row = resp.data[0]
                prefs_raw = row.get("active_preferences") or {}
                prefs = ExtractedIntent.model_validate(prefs_raw) if prefs_raw else None
                return row["id"], prefs

        insert_resp = sb.table("user_sessions").insert({"active_preferences": {}}).execute()
        if not insert_resp.data:
            raise ExternalProviderError("Supabase", "Failed to create user session.")
        return insert_resp.data[0]["id"], None
    except ServiceConfigError:
        raise
    except ExternalProviderError:
        raise
    except Exception as exc:
        raise ExternalProviderError("Supabase", str(exc)) from exc


def save_session_turn(
    session_id: str,
    raw_input: str,
    extracted_intent: ExtractedIntent,
    edited_input: str | None = None,
) -> None:
    """Persist updated preferences and conversation turn to Supabase."""
    sb = get_supabase_client()
    try:
        sb.table("user_sessions").update(
            {
                "active_preferences": extracted_intent.model_dump(),
                "current_location": extracted_intent.location,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        ).eq("id", session_id).execute()

        sb.table("conversation_turns").insert(
            {
                "session_id": session_id,
                "raw_input": raw_input,
                "edited_input": edited_input,
                "extracted_intent": extracted_intent.model_dump(),
                "clarification_asked": extracted_intent.clarification_question,
            }
        ).execute()
    except ServiceConfigError:
        raise
    except Exception as exc:
        raise ExternalProviderError("Supabase", str(exc)) from exc
