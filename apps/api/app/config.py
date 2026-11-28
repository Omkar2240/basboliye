from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "basboliye API"
    app_timezone: str = "Asia/Mumbai"
    cors_origins: str = "http://localhost:8081,http://localhost:19006,http://localhost:3000"

    # Sarvam AI Speech-to-Text
    sarvam_api_key: str = ""
    sarvam_ws_url: str = "wss://api.sarvam.ai/speech-to-text/ws"
    sarvam_rest_url: str = "https://api.sarvam.ai/speech-to-text"

    # Inception Labs via langchain-openai
    inception_api_key: str = ""
    inception_base_url: str = "https://api.inceptionlabs.ai/v1"
    inception_model: str = "mercury-3"

    # Supabase PostgreSQL
    supabase_url: str = ""
    supabase_service_role_key: str = ""

    # Swiggy Food MCP
    swiggy_mcp_url: str = "https://mcp.swiggy.com/food"
    swiggy_auth_base_url: str = "https://mcp.swiggy.com"
    swiggy_client_id: str = ""
    swiggy_redirect_uri: str = "http://localhost:8000/api/v1/auth/swiggy/callback"

    # Google Custom Search (for verified Swiggy/Zomato links)
    google_cse_api_key: str = ""
    google_cse_cx: str = ""


settings = Settings()
