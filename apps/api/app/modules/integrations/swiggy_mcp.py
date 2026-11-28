import base64
import hashlib
import logging
import secrets
from typing import Any
from urllib.parse import urlencode

import httpx
from pydantic import BaseModel, Field

from app.config import settings
from app.errors import ExternalProviderError, ProviderAuthError, ServiceConfigError
from app.modules.discovery.engine import enforce_link_integrity
from app.modules.intent.extractor import get_inception_llm
from app.schemas.food import ExtractedIntent, RestaurantOut

logger = logging.getLogger("basboliye.swiggy_mcp")


class SwiggyAgentOutput(BaseModel):
    """Structured output parsed strictly from Swiggy Food MCP tool responses."""

    recommended_dishes: list[str] = Field(default_factory=list)
    restaurants: list[RestaurantOut] = Field(default_factory=list)
    summary: str | None = None


def generate_pkce_pair() -> tuple[str, str]:
    """Generate OAuth 2.1 PKCE code_verifier and S256 code_challenge."""
    verifier = secrets.token_urlsafe(48)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return verifier, challenge


async def register_dynamic_swiggy_client(redirect_uri: str) -> str:
    """Register an OAuth 2.1 public client dynamically via Swiggy's RFC 8414 / RFC 7591 metadata."""
    async with httpx.AsyncClient(timeout=15.0) as client:
        meta_resp = await client.get(f"{settings.swiggy_auth_base_url}/.well-known/oauth-authorization-server")
        if meta_resp.status_code >= 400:
            raise ExternalProviderError(
                "Swiggy OAuth",
                f"Failed to fetch OAuth metadata ({meta_resp.status_code}): {meta_resp.text}",
            )
        meta = meta_resp.json()
        reg_endpoint = meta.get("registration_endpoint")
        if not reg_endpoint:
            raise ServiceConfigError("Swiggy MCP OAuth", "SWIGGY_CLIENT_ID")

        reg_resp = await client.post(
            reg_endpoint,
            json={
                "client_name": "basboliye",
                "redirect_uris": [redirect_uri],
                "grant_types": ["authorization_code"],
                "response_types": ["code"],
                "token_endpoint_auth_method": "none",
            },
        )
    if reg_resp.status_code >= 400:
        raise ExternalProviderError(
            "Swiggy OAuth",
            f"Dynamic client registration failed ({reg_resp.status_code}): {reg_resp.text}",
        )
    client_id = reg_resp.json().get("client_id")
    if not client_id:
        raise ExternalProviderError("Swiggy OAuth", "Registration response did not include client_id.")
    return client_id


async def resolve_swiggy_client_id(redirect_uri: str) -> str:
    """Use configured SWIGGY_CLIENT_ID or dynamically register one for the redirect URI."""
    configured = settings.swiggy_client_id.strip()
    if configured:
        return configured
    return await register_dynamic_swiggy_client(redirect_uri)


def build_swiggy_authorize_url(
    state: str,
    code_challenge: str,
    client_id: str,
    redirect_uri: str | None = None,
) -> str:
    """Build Swiggy MCP OAuth 2.1 authorization URL."""
    params = {
        "response_type": "code",
        "client_id": client_id,
        "redirect_uri": redirect_uri or settings.swiggy_redirect_uri,
        "state": state,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
    }
    return f"{settings.swiggy_auth_base_url}/auth/authorize?{urlencode(params)}"


async def exchange_swiggy_code(
    code: str,
    code_verifier: str,
    client_id: str | None = None,
    redirect_uri: str | None = None,
) -> dict[str, Any]:
    """Exchange Swiggy OAuth authorization code for Bearer access token."""
    resolved_client_id = (client_id or settings.swiggy_client_id).strip()
    if not resolved_client_id:
        raise ServiceConfigError("Swiggy MCP OAuth", "SWIGGY_CLIENT_ID")

    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(
            f"{settings.swiggy_auth_base_url}/auth/token",
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": redirect_uri or settings.swiggy_redirect_uri,
                "client_id": resolved_client_id,
                "code_verifier": code_verifier,
            },
        )
    if resp.status_code >= 400:
        raise ExternalProviderError("Swiggy OAuth", f"Token exchange failed ({resp.status_code}): {resp.text}")
    return resp.json()


async def logout_swiggy_token(token: str) -> None:
    """Revoke Swiggy MCP Bearer token."""
    async with httpx.AsyncClient(timeout=10.0) as client:
        await client.post(
            f"{settings.swiggy_auth_base_url}/auth/logout",
            headers={"Authorization": f"Bearer {token}"},
        )


async def search_swiggy_via_langgraph(
    swiggy_token: str | None,
    prefs: ExtractedIntent,
    time_context: dict[str, str],
    latitude: float | None = None,
    longitude: float | None = None,
) -> SwiggyAgentOutput:
    """Use LangGraph + langchain-mcp-adapters to query live Swiggy Food MCP tools."""
    if not swiggy_token or not swiggy_token.strip():
        raise ProviderAuthError()

    from langchain_mcp_adapters.client import MultiServerMCPClient
    from langgraph.prebuilt import create_react_agent

    llm = get_inception_llm()

    try:
        client = MultiServerMCPClient(
            {
                "swiggy-food": {
                    "url": settings.swiggy_mcp_url,
                    "transport": "streamable_http",
                    "headers": {"Authorization": f"Bearer {swiggy_token.strip()}"},
                }
            }
        )
        tools = await client.get_tools()
        logger.info("Loaded %d Swiggy MCP tools: %s", len(tools), [t.name for t in tools])
    except Exception as exc:
        logger.exception("Failed to load Swiggy MCP tools")
        raise ExternalProviderError("Swiggy Food MCP", f"Could not load MCP tools: {exc}") from exc

    agent = create_react_agent(
        llm,
        tools,
        response_format=SwiggyAgentOutput,
    )

    gps_line = (
        f"User GPS coordinates: latitude={latitude}, longitude={longitude}.\n"
        if latitude is not None and longitude is not None
        else ""
    )
    query_prompt = (
        f"Current local time (Asia/Mumbai): {time_context['current_time_readable']} ({time_context['meal_window']}).\n"
        f"{gps_line}"
        f"User food preferences: {prefs.model_dump_json()}.\n"
        "Follow these steps WITHOUT asking the user follow-up questions:\n"
        "1. Call `get_addresses` to get the user's saved Swiggy addresses. Automatically select the address whose city/area matches `location` (or the first available address if none/multiple match). NEVER stop to ask the user to choose between address 1 or 2.\n"
        "2. Immediately call `search_restaurants` (and/or `search_menu`) using the selected `addressId` and the user's cravings, cuisine, veg/non-veg preference, and budget.\n"
        "3. For the top matching restaurants (up to 5), call `get_restaurant_menu` if needed to get real dish names and INR prices.\n"
        "4. Check every restaurant object returned by Swiggy MCP tools for any `url`, `link`, `cta.link`, `deeplink`, or `swiggy_url` field and map it to `swiggy_url` if it is a valid `https://` URL.\n"
        "CRITICAL RULES:\n"
        "- ONLY return restaurants, menu items, prices, ratings, and Swiggy URLs actually returned by the Swiggy MCP tools.\n"
        "- NEVER fabricate or guess prices, ratings, or URLs. Leave missing fields as null.\n"
        "- Include closed restaurants if returned by tools, with is_open=false and status_label='CLOSED'."
    )

    try:
        logger.info("Invoking Swiggy LangGraph agent for prefs=%s", prefs.model_dump())
        result = await agent.ainvoke(
            {"messages": [{"role": "user", "content": query_prompt}]}
        )
        for idx, msg in enumerate(result.get("messages", [])):
            msg_type = getattr(msg, "type", type(msg).__name__)
            tool_calls = getattr(msg, "tool_calls", None)
            content_preview = str(getattr(msg, "content", ""))[:4000]
            logger.info("LangGraph msg[%d] (%s) tool_calls=%s content=%s", idx, msg_type, tool_calls, content_preview)

        structured = result.get("structured_response")
        logger.info("LangGraph structured_response=%s", structured)
        if structured is None:
            raise ExternalProviderError("Swiggy Food MCP", "Agent did not return structured restaurant data.")
        if not isinstance(structured, SwiggyAgentOutput):
            structured = SwiggyAgentOutput.model_validate(structured)
        structured.restaurants = enforce_link_integrity(structured.restaurants)
        return structured
    except (ProviderAuthError, ExternalProviderError, ServiceConfigError):
        raise
    except Exception as exc:
        logger.exception("Swiggy LangGraph agent execution failed")
        raise ExternalProviderError("Swiggy Food MCP", str(exc)) from exc
