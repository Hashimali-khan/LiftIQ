"""A stand-in for the AI, for the end-to-end test and for trying the app without a key (AI_PROVIDER=mock).

It makes no network calls. Settings refuses it unless Supabase runs on this machine, so made-up
answers can never reach real users. Features without an answer here behave as if the AI were down.
"""
import json

from app.core.errors import ProviderError
from app.schemas.coach import CoachAnswer
from app.schemas.food import MealEstimate
from app.schemas.plans import PlanAnswer, PlanTargets


def plan(message: dict) -> dict:
    return {**{name: message["baseline"][name] for name in PlanTargets.model_fields},
            "explanation": "Mock plan: the calculated baseline, unchanged.", "tips": ["Mock tip: eat regular meals."]}


ANSWERS = {
    PlanAnswer: plan,
    MealEstimate: lambda _: {"items": [{"name": "Mock meal", "weight_g": 200, "calories": 300, "protein_g": 20,
                                        "carbs_g": 30, "fat_g": 10, "fiber_g": 5}]},
    CoachAnswer: lambda _: {"reply": "This is a mock answer.", "recommendations": [], "exercises": []},
}


class MockProvider:
    name, model = "mock", "mock"

    def ensure_configured(self) -> None:
        pass

    async def complete(self, schema, system: str, user: str):
        from app.services.ai_service import Completion
        if schema not in ANSWERS:
            raise ProviderError("provider_unavailable", "The mock AI has no answer for this feature.", 503)
        return Completion(json.dumps(ANSWERS[schema](json.loads(user))))
