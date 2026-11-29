import base64
import logging
import secrets
from fastapi import FastAPI, File, Header, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from pydantic import BaseModel

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("basboliye.api")

from app.config import settings
from app.errors import BasboliyeError
from app.modules.context.session_store import create_or_get_session, save_session_turn
from app.modules.integrations.supabase_catalog import search_supabase_restaurants
from app.modules.integrations.swiggy_mcp import (
    build_swiggy_authorize_url,
    exchange_swiggy_code,
    generate_pkce_pair,
    logout_swiggy_token,
    resolve_swiggy_client_id,
    search_swiggy_via_langgraph,
)
from app.modules.intent.extractor import extract_food_intent
from app.modules.recommendations.engine import rank_restaurants
from app.modules.transcription.sarvam_stt import transcribe_audio_with_sarvam
from app.schemas.food import (
    IntentExtractRequest,
    IntentExtractResponse,
    SearchRestaurantsRequest,
    SearchRestaurantsResponse,
    TranscriptionResponse,
)
from app.utils.time_context import get_current_time_context

app = FastAPI(title=settings.app_name, version="0.1.0")

origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_origin_regex=r"https://.*\.(vercel\.app|pages\.dev|trycloudflare\.com)",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(BasboliyeError)
async def basboliye_error_handler(_, exc: BasboliyeError) -> JSONResponse:
    logger.error("API error [%s] (%s): %s | hint=%s", exc.status_code, exc.code, exc.message, exc.action_hint)
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "code": exc.code,
            "message": exc.message,
            "action_hint": exc.action_hint,
        },
    )


@app.get("/health")
async def health() -> dict:
    return {
        "status": "ok",
        "app": "basboliye",
        "time_context": get_current_time_context(),
    }


class Base64AudioRequest(BaseModel):
    audio_base64: str
    filename: str = "recording.m4a"
    mime_type: str = "audio/m4a"


@app.post("/api/v1/transcribe", response_model=TranscriptionResponse)
async def transcribe_voice(file: UploadFile = File(...)) -> TranscriptionResponse:
    audio_bytes = await file.read()
    return await transcribe_audio_with_sarvam(
        audio_bytes,
        filename=file.filename or "recording.wav",
        mime_type=file.content_type or "audio/wav",
    )


@app.post("/api/v1/transcribe/base64", response_model=TranscriptionResponse)
async def transcribe_voice_base64(payload: Base64AudioRequest) -> TranscriptionResponse:
    raw_b64 = payload.audio_base64.split(",")[-1]
    audio_bytes = base64.b64decode(raw_b64)
    return await transcribe_audio_with_sarvam(
        audio_bytes,
        filename=payload.filename,
        mime_type=payload.mime_type,
    )


@app.post("/api/v1/intent/extract", response_model=IntentExtractResponse)
async def extract_intent(payload: IntentExtractRequest) -> IntentExtractResponse:
    time_context = get_current_time_context()
    session_id, existing = create_or_get_session(payload.session_id)
    intent = await extract_food_intent(
        user_text=payload.text,
        time_context=time_context,
        existing_intent=existing if payload.is_refinement else None,
    )
    if intent.meal_type is None:
        intent.meal_type = time_context["meal_window"]  # type: ignore[assignment]
    if intent.location is None and payload.default_location:
        intent.location = payload.default_location
    save_session_turn(session_id=session_id, raw_input=payload.text, extracted_intent=intent)
    return IntentExtractResponse(
        session_id=session_id,
        intent=intent,
        time_context=time_context,
    )


_PENDING_SWIGGY_OAUTH: dict[str, dict[str, str]] = {}
_SWIGGY_TOKENS_BY_STATE: dict[str, str] = {}
_LATEST_SWIGGY_TOKEN: str | None = None


class SwiggyTokenExchangeRequest(BaseModel):
    code: str
    state: str | None = None
    code_verifier: str | None = None
    client_id: str | None = None
    redirect_uri: str | None = None


@app.get("/api/v1/auth/swiggy/start")
async def swiggy_auth_start(redirect_uri: str | None = None) -> dict[str, str]:
    target_redirect = redirect_uri or settings.swiggy_redirect_uri
    state = secrets.token_urlsafe(24)
    verifier, challenge = generate_pkce_pair()
    client_id = await resolve_swiggy_client_id(target_redirect)
    _PENDING_SWIGGY_OAUTH[state] = {
        "code_verifier": verifier,
        "client_id": client_id,
        "redirect_uri": target_redirect,
    }
    auth_url = build_swiggy_authorize_url(
        state=state,
        code_challenge=challenge,
        client_id=client_id,
        redirect_uri=target_redirect,
    )
    logger.info("Swiggy OAuth started (redirect_uri=%s)", target_redirect)
    return {
        "authorize_url": auth_url,
        "state": state,
        "code_verifier": verifier,
        "client_id": client_id,
        "redirect_uri": target_redirect,
    }


@app.get("/api/v1/auth/swiggy/login")
async def swiggy_auth_login() -> RedirectResponse:
    """Browser-friendly endpoint for laptop login at http://localhost:8000/api/v1/auth/swiggy/login."""
    started = await swiggy_auth_start(redirect_uri="http://localhost:8000/api/v1/auth/swiggy/callback")
    return RedirectResponse(url=started["authorize_url"])


@app.get("/api/v1/auth/swiggy/callback", response_class=HTMLResponse)
async def swiggy_auth_callback(
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
) -> HTMLResponse:
    global _LATEST_SWIGGY_TOKEN
    if error:
        logger.error("Swiggy OAuth callback error: %s", error)
        return HTMLResponse(
            f"<html><body style='font-family:sans-serif;padding:32px'><h2>Swiggy Login Failed</h2><p>{error}</p></body></html>",
            status_code=400,
        )
    if not code or not state:
        return HTMLResponse(
            "<html><body style='font-family:sans-serif;padding:32px'><h2>Missing code or state</h2></body></html>",
            status_code=400,
        )

    pending = _PENDING_SWIGGY_OAUTH.pop(state, {})
    verifier = pending.get("code_verifier") or ""
    client_id = pending.get("client_id")
    redirect_uri = pending.get("redirect_uri")
    token_data = await exchange_swiggy_code(
        code=code,
        code_verifier=verifier,
        client_id=client_id,
        redirect_uri=redirect_uri,
    )
    access_token = token_data.get("access_token")
    if access_token:
        _SWIGGY_TOKENS_BY_STATE[state] = access_token
        _LATEST_SWIGGY_TOKEN = access_token
        logger.info("Swiggy OAuth callback token stored for state=%s", state[:8])

    return HTMLResponse(
        """
        <html>
          <body style="font-family: system-ui, sans-serif; background:#F7F5EE; color:#14171A; padding:40px; text-align:center;">
            <h1 style="color:#07473A;">Swiggy Connected!</h1>
            <p>You can close this browser tab and return to <strong>basboliye</strong>.</p>
          </body>
        </html>
        """
    )


@app.get("/api/v1/auth/swiggy/status")
async def swiggy_auth_status(state: str | None = None) -> dict[str, str | bool | None]:
    token = _SWIGGY_TOKENS_BY_STATE.get(state) if state else _LATEST_SWIGGY_TOKEN
    return {"connected": bool(token), "access_token": token}


@app.post("/api/v1/auth/swiggy/token")
async def swiggy_auth_token(payload: SwiggyTokenExchangeRequest) -> dict:
    global _LATEST_SWIGGY_TOKEN
    pending = _PENDING_SWIGGY_OAUTH.pop(payload.state, {}) if payload.state else {}
    verifier = payload.code_verifier or pending.get("code_verifier") or ""
    client_id = payload.client_id or pending.get("client_id")
    redirect_uri = payload.redirect_uri or pending.get("redirect_uri")
    token_data = await exchange_swiggy_code(
        code=payload.code,
        code_verifier=verifier,
        client_id=client_id,
        redirect_uri=redirect_uri,
    )
    if token_data.get("access_token"):
        _LATEST_SWIGGY_TOKEN = token_data["access_token"]
        if payload.state:
            _SWIGGY_TOKENS_BY_STATE[payload.state] = token_data["access_token"]
    logger.info("Swiggy OAuth token exchange succeeded")
    return token_data


@app.post("/api/v1/auth/swiggy/logout")
async def swiggy_auth_logout(authorization: str | None = Header(default=None)) -> dict[str, str]:
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
        if token:
            await logout_swiggy_token(token)
    return {"status": "logged_out"}


@app.post("/api/v1/restaurants/search", response_model=SearchRestaurantsResponse)
async def search_restaurants(
    payload: SearchRestaurantsRequest,
    x_swiggy_token: str | None = Header(default=None),
) -> SearchRestaurantsResponse:
    time_context = get_current_time_context()
    session_id, existing = create_or_get_session(payload.session_id)

    active_prefs = payload.preferences
    if active_prefs.meal_type is None:
        active_prefs.meal_type = time_context["meal_window"]  # type: ignore[assignment]
    if payload.refinement_text:
        active_prefs = await extract_food_intent(
            user_text=payload.refinement_text,
            time_context=time_context,
            existing_intent=existing or payload.preferences,
        )
        save_session_turn(
            session_id=session_id,
            raw_input=payload.refinement_text,
            extracted_intent=active_prefs,
        )

    notices: list[str] = []
    active_swiggy_token = x_swiggy_token or _LATEST_SWIGGY_TOKEN

    if active_swiggy_token:
        try:
            agent_out = await search_swiggy_via_langgraph(
                swiggy_token=active_swiggy_token,
                prefs=active_prefs,
                time_context=time_context,
                latitude=payload.latitude,
                longitude=payload.longitude,
            )
            if agent_out.restaurants:
                ranked = rank_restaurants(agent_out.restaurants, active_prefs)
                return SearchRestaurantsResponse(
                    session_id=session_id,
                    recommended_dishes=agent_out.recommended_dishes,
                    restaurants=ranked,
                    time_context=time_context,
                    agent_summary=agent_out.summary,
                    provider_notices=notices,
                )
            notices.append("Swiggy MCP returned 0 restaurants; showing verified Supabase catalog.")
        except Exception as exc:
            logger.warning("Swiggy MCP failed (%s); using Supabase catalog.", exc)
            notices.append(f"Swiggy MCP unavailable ({exc}); showing verified Supabase catalog.")
    else:
        notices.append("Swiggy OAuth not connected; showing verified Supabase catalog.")

    dishes, sb_restaurants, summary = await search_supabase_restaurants(active_prefs, time_context)
    ranked = rank_restaurants(sb_restaurants, active_prefs)
    return SearchRestaurantsResponse(
        session_id=session_id,
        recommended_dishes=dishes,
        restaurants=ranked,
        time_context=time_context,
        agent_summary=summary,
        provider_notices=notices,
    )
