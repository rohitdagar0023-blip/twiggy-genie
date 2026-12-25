"""Pydantic schemas for discovery recommendations, Smart Combos, add-ons, reorder, and analytics."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.commerce import CartResponse, DishResponse, RestaurantSummary

RecommendationCollection = Literal["smart", "quick_bites", "budget", "jain", "popular"]


class RecommendedDishItem(BaseModel):
    dish: DishResponse
    score: float = Field(ge=0.0, le=1.0)
    reasons: list[str]


class RecommendationsResponse(BaseModel):
    collection: RecommendationCollection
    city: str
    applied_diet: str
    enforced_excluded_allergens: list[str]
    budget_cap_inr: int | None = None
    total: int
    items: list[RecommendedDishItem]
    popular_restaurants: list[RestaurantSummary] = Field(default_factory=list)


class SmartComboItem(BaseModel):
    combo_id: str
    restaurant_id: str
    restaurant_name: str
    cuisine: str
    city: str
    items: list[DishResponse]
    combined_price: int
    eta_minutes: int
    within_budget: bool | None = None
    reasons: list[str]


class SmartCombosResponse(BaseModel):
    city: str
    applied_diet: str
    enforced_excluded_allergens: list[str]
    budget_cap_inr: int | None = None
    total: int
    items: list[SmartComboItem]


class CartSuggestionsResponse(BaseModel):
    restaurant_id: str | None = None
    restaurant_name: str | None = None
    budget_remaining_inr: int | None = None
    total: int
    items: list[RecommendedDishItem]


class ReorderRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    replace_cart: bool = True


class SkippedReorderItem(BaseModel):
    dish_id: str
    dish_name: str
    reason: str


class ReorderResponse(BaseModel):
    order_id: str
    restaurant_id: str
    restaurant_name: str
    added_count: int
    skipped_items: list[SkippedReorderItem] = Field(default_factory=list)
    cart: CartResponse


CLIENT_ALLOWED_EVENTS = (
    "home_rail_viewed",
    "recommendation_clicked",
    "hero_search_submitted",
    "combo_clicked",
    "addon_suggested",
    "addon_accepted",
    "quick_bite_clicked",
    "budget_meal_clicked",
)

ClientEventName = Literal[
    "home_rail_viewed",
    "recommendation_clicked",
    "hero_search_submitted",
    "combo_clicked",
    "addon_suggested",
    "addon_accepted",
    "quick_bite_clicked",
    "budget_meal_clicked",
]


class TrackEventRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event_name: ClientEventName
    source: Literal["web", "chat"] = "web"
    session_id: str | None = Field(default=None, max_length=64)
    properties: dict[str, Any] = Field(default_factory=dict)


class TrackEventResponse(BaseModel):
    ok: bool = True
    event_id: str | None = None


class AnalyticsSummaryResponse(BaseModel):
    total_events: int
    counts_by_event: dict[str, int]
