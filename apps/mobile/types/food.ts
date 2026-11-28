export type HungerLevel = "low" | "medium" | "high";
export type FoodPreference = "veg" | "non_veg" | "egg" | "vegan";
export type MealType = "breakfast" | "lunch" | "snacks" | "dinner" | "late_night";

export interface AmbiguousField {
  field: string;
  detected_value: string;
  question: string;
}

export interface ExtractedIntent {
  mood: string | null;
  hunger_level: HungerLevel | null;
  cravings: string[];
  food_preference: FoodPreference | null;
  cuisine_preference: string[];
  budget_inr: number | null;
  meal_type: MealType | null;
  dietary_restrictions: string[];
  location: string | null;
  language_detected: string;
  ambiguous_fields: AmbiguousField[];
  clarification_question: string | null;
}

export interface TimeContext {
  timezone: string;
  current_time_iso: string;
  current_time_readable: string;
  meal_window: string;
}

export interface TranscriptionResponse {
  transcript: string;
  language_code: string | null;
  provider: "sarvam_ws" | "sarvam_rest";
  request_id: string | null;
}

export interface IntentExtractResponse {
  session_id: string;
  intent: ExtractedIntent;
  time_context: TimeContext;
}

export interface MenuItemOut {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  price_inr: number | null;
  swiggy_price_inr?: number | null;
  zomato_price_inr?: number | null;
  cheapest_platform?: "swiggy" | "zomato" | "tie" | null;
  savings_inr?: number | null;
  veg_type: string | null;
  tags: string[];
  is_available: boolean;
}

export interface RestaurantOut {
  id: string;
  name: string;
  image_url: string | null;
  rating: number | null;
  cuisines: string[];
  distance_km: number | null;
  is_open: boolean | null;
  status_label: "OPEN" | "CLOSED" | "UNKNOWN";
  area: string | null;
  menu_items: MenuItemOut[];
  zomato_url: string | null;
  swiggy_url: string | null;
  google_maps_url?: string | null;
  ordering_link_status: string;
  data_source: string;
}

export interface SearchRestaurantsResponse {
  session_id: string;
  recommended_dishes: string[];
  restaurants: RestaurantOut[];
  time_context: TimeContext;
  agent_summary: string | null;
  provider_notices?: string[];
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  action_hint?: string | null;
}
