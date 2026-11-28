import json
from typing import TYPE_CHECKING

from app.config import settings
from app.errors import IntentExtractionError, ServiceConfigError
from app.schemas.food import ExtractedIntent

if TYPE_CHECKING:
    from langchain_openai import ChatOpenAI


def get_inception_llm() -> "ChatOpenAI":
    """Create a ChatOpenAI client configured for Inception Labs."""
    from langchain_openai import ChatOpenAI

    api_key = settings.inception_api_key.strip()
    if not api_key:
        raise ServiceConfigError("Inception Labs LLM", "INCEPTION_API_KEY")

    return ChatOpenAI(
        model=settings.inception_model,
        temperature=0,
        api_key=api_key,
        base_url=settings.inception_base_url,
    )


SYSTEM_PROMPT = """You are basboliye's food intent extraction engine for Indian users.
Users speak or type in English, Hindi, Marathi, Hinglish (Hindi-English mix), or Marathi-English mix.

Examples:
- "I'm tired and craving something spicy." -> mood: "tired", cravings: ["spicy"]
- "Mujhe kuch tasty aur affordable khana hai." -> cravings: ["tasty"], budget_inr: null (do NOT invent a number!)
- "Aaj kuch light khane ka mann hai." -> cravings: ["light"]
- "I'm very hungry. Find chicken biryani under ₹250." -> hunger_level: "high", food_preference: "non_veg", cuisine_preference: ["biryani"], budget_inr: 250

STRICT RULES:
1. NEVER invent missing information. If a field is not stated by the user, set it to null (or [] for lists).
2. NEVER infer mood solely from tone—only extract mood if explicitly stated (e.g., tired, stressed, happy, sad, bored).
3. Handle Indian English, Hinglish, and Marathi-English code-switching accurately (e.g., "upvas", "tikhat", "masaledar", "sasta", "bhook lagi hai", "khup bhuk lagli aahe").
4. If a number or budget looks potentially misheard or ambiguous (e.g., unusually low like ₹15 or ₹150 when context suggests ₹250, or unclear currency), add an entry to ambiguous_fields to confirm.
5. Ask at most ONE short clarification_question ONLY when essential info is missing (e.g., "Are you looking for a light snack or a proper meal?" or "Veg or non-veg?"). If enough info exists to search, set clarification_question to null.
"""


async def extract_food_intent(
    user_text: str,
    time_context: dict[str, str],
    existing_intent: ExtractedIntent | None = None,
) -> ExtractedIntent:
    """Extract or refine structured food preferences using Inception Labs via langchain-openai."""
    llm = get_inception_llm()
    structured_llm = llm.with_structured_output(ExtractedIntent)

    context_block = f"Current local time (Asia/Mumbai): {time_context['current_time_readable']} (typical meal window: {time_context['meal_window']})."
    if existing_intent is not None:
        user_prompt = (
            f"{context_block}\n"
            f"Existing preferences JSON:\n{json.dumps(existing_intent.model_dump(), ensure_ascii=False)}\n\n"
            f"User refinement message: {user_text}\n"
            "Update ONLY the preferences implied by the refinement while preserving all other existing preferences."
        )
    else:
        user_prompt = f"{context_block}\nUser message: {user_text}"

    try:
        result = await structured_llm.ainvoke(
            [
                ("system", SYSTEM_PROMPT),
                ("user", user_prompt),
            ]
        )
        if not isinstance(result, ExtractedIntent):
            return ExtractedIntent.model_validate(result)
        return result
    except ServiceConfigError:
        raise
    except Exception as exc:
        raise IntentExtractionError(str(exc)) from exc
