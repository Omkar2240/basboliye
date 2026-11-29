from typing import Literal
from pydantic import BaseModel, Field


HungerLevel = Literal["low", "medium", "high"]
FoodPreference = Literal["veg", "non_veg", "egg", "vegan"]
MealType = Literal["breakfast", "lunch", "snacks", "dinner", "late_night"]


class AmbiguousField(BaseModel):
    field: str = Field(..., description="Name of the potentially misheard field, e.g. budget_inr")
    detected_value: str = Field(..., description="Value heard in transcription")
    question: str = Field(..., description="Short confirmation prompt for the user")


class ExtractedIntent(BaseModel):
    """Structured food intent extracted from user speech/text without inventing missing data."""

    mood: str | None = Field(default=None, description="Explicitly stated mood (happy, tired, stressed, etc.)")
    hunger_level: HungerLevel | None = Field(default=None, description="Explicitly stated hunger level")
    cravings: list[str] = Field(default_factory=list, description="Flavour or texture cravings (spicy, sweet, crispy, light)")
    food_preference: FoodPreference | None = Field(default=None, description="Dietary veg/non-veg preference")
    cuisine_preference: list[str] = Field(default_factory=list, description="Preferred cuisines or dishes")
    budget_inr: int | None = Field(default=None, description="Maximum budget in Indian Rupees")
    meal_type: MealType | None = Field(default=None, description="Explicitly stated meal type")
    dietary_restrictions: list[str] = Field(default_factory=list, description="Dietary restrictions like Jain, no onion/garlic")
    location: str | None = Field(default=None, description="Area/locality/city if provided by user")
    language_detected: str = Field(default="en", description="Detected language: en, hi, mr, hinglish, marathi_english")
    ambiguous_fields: list[AmbiguousField] = Field(default_factory=list)
    clarification_question: str | None = Field(
        default=None,
        description="At most ONE short follow-up question when essential information is missing.",
    )


class TranscriptionResponse(BaseModel):
    transcript: str
    language_code: str | None = None
    provider: Literal["sarvam_ws", "sarvam_rest"]
    request_id: str | None = None


class IntentExtractRequest(BaseModel):
    text: str = Field(..., min_length=1)
    session_id: str | None = None
    is_refinement: bool = False
    default_location: str | None = None


class IntentExtractResponse(BaseModel):
    session_id: str
    intent: ExtractedIntent
    time_context: dict[str, str]


class SearchRestaurantsRequest(BaseModel):
    session_id: str | None = None
    preferences: ExtractedIntent
    refinement_text: str | None = None
    latitude: float | None = None
    longitude: float | None = None


class MenuItemOut(BaseModel):
    id: str
    name: str
    description: str | None = None
    image_url: str | None = None
    price_inr: int | None = None
    swiggy_price_inr: int | None = None
    zomato_price_inr: int | None = None
    cheapest_platform: Literal["swiggy", "zomato", "tie"] | None = None
    savings_inr: int | None = None
    veg_type: str | None = None
    tags: list[str] = Field(default_factory=list)
    is_available: bool = True


class RestaurantOut(BaseModel):
    id: str
    name: str
    image_url: str | None = None
    rating: float | None = None
    cuisines: list[str] = Field(default_factory=list)
    distance_km: float | None = None
    is_open: bool | None = None
    status_label: Literal["OPEN", "CLOSED", "UNKNOWN"] = "UNKNOWN"
    area: str | None = None
    city: str | None = None
    menu_items: list[MenuItemOut] = Field(default_factory=list)
    zomato_url: str | None = None
    swiggy_url: str | None = None
    google_maps_url: str | None = None
    ordering_link_status: str
    data_source: str = "swiggy_mcp"


class SearchRestaurantsResponse(BaseModel):
    session_id: str
    recommended_dishes: list[str]
    restaurants: list[RestaurantOut]
    time_context: dict[str, str]
    agent_summary: str | None = None
    provider_notices: list[str] = Field(default_factory=list)
