"""SQLAlchemy ORM model exports (import here so Base.metadata includes all 13 tables)."""

from app.models.catalog import (
    ALLOWED_ALLERGENS,
    ALLOWED_VEG_TYPES,
    Dish,
    DishAllergen,
    Restaurant,
)
from app.models.commerce import (
    Cart,
    CartItem,
    Order,
    OrderConfirmation,
    OrderEvent,
    OrderItem,
)
from app.models.conversation import Conversation, ConversationMessage
from app.models.engagement import ProductEvent
from app.models.user import ALLOWED_DIETS, AccessToken, Address, User, UserProfile

__all__ = [
    "ALLOWED_ALLERGENS",
    "ALLOWED_DIETS",
    "ALLOWED_VEG_TYPES",
    "AccessToken",
    "Address",
    "Cart",
    "CartItem",
    "Conversation",
    "ConversationMessage",
    "Dish",
    "DishAllergen",
    "Order",
    "OrderConfirmation",
    "OrderEvent",
    "OrderItem",
    "ProductEvent",
    "Restaurant",
    "User",
    "UserProfile",
]
