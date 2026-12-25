"""Pydantic v2 schemas for user authentication, profiles, addresses, and eval tokens."""

from __future__ import annotations

from datetime import datetime
import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.catalog import ALLOWED_ALLERGENS
from app.schemas.common import DietType

VALID_CITIES: dict[str, str] = {
    "bengaluru": "Bengaluru",
    "mumbai": "Mumbai",
    "delhi": "Delhi",
    "hyderabad": "Hyderabad",
    "pune": "Pune",
    "chennai": "Chennai",
}

ALLOWED_ALLERGEN_SET = frozenset(ALLOWED_ALLERGENS)


def normalize_city(value: str) -> str:
    cleaned = value.strip()
    canonical = VALID_CITIES.get(cleaned.lower())
    if canonical is None:
        raise ValueError(
            f"Unsupported city {value!r}. Expected one of: {', '.join(VALID_CITIES.values())}."
        )
    return canonical


def normalize_allergens(values: list[str]) -> list[str]:
    normalized: list[str] = []
    seen: set[str] = set()
    for item in values:
        if not isinstance(item, str):
            raise ValueError("Allergen entries must be strings.")
        code = item.strip().lower()
        if code not in ALLOWED_ALLERGEN_SET:
            raise ValueError(
                f"Unsupported allergen {item!r}. Expected one of: {', '.join(ALLOWED_ALLERGENS)}."
            )
        if code not in seen:
            seen.add(code)
            normalized.append(code)
    return normalized


class AddressCreateRequest(BaseModel):
    """Create a new delivery address for the authenticated user."""

    model_config = ConfigDict(extra="forbid")

    label: str = Field(default="Home", min_length=1, max_length=64)
    address_line: str = Field(..., min_length=3, max_length=500)
    city: str
    lat: float | None = Field(default=None, ge=-90.0, le=90.0)
    lng: float | None = Field(default=None, ge=-180.0, le=180.0)
    is_default: bool = False

    @field_validator("city")
    @classmethod
    def validate_city(cls, value: str) -> str:
        return normalize_city(value)

    @field_validator("label", "address_line")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class AddressResponse(BaseModel):
    """Saved delivery address returned to its owner."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    label: str
    address_line: str
    city: str
    lat: float | None
    lng: float | None
    is_default: bool
    created_at: datetime


class UserProfileResponse(BaseModel):
    """User dietary and allergen profile."""

    model_config = ConfigDict(from_attributes=True)

    diet: DietType
    allergens: list[str]
    city: str
    default_budget: int | None


class UserMeResponse(BaseModel):
    """Authenticated identity response for GET/PATCH /api/auth/me."""

    id: uuid.UUID
    email: str
    full_name: str
    role: str
    profile: UserProfileResponse
    addresses: list[AddressResponse]
    default_address: AddressResponse | None


class SignupRequest(BaseModel):
    """Payload for POST /api/auth/signup."""

    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    city: str
    delivery_address: str = Field(..., min_length=3, max_length=500)
    lat: float | None = Field(default=None, ge=-90.0, le=90.0)
    lng: float | None = Field(default=None, ge=-180.0, le=180.0)
    diet: DietType = DietType.NONVEG
    allergens: list[str] = Field(default_factory=list)
    default_budget: int | None = Field(default=None, gt=0)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @field_validator("city")
    @classmethod
    def validate_city(cls, value: str) -> str:
        return normalize_city(value)

    @field_validator("allergens")
    @classmethod
    def validate_allergens(cls, value: list[str]) -> list[str]:
        return normalize_allergens(value)

    @field_validator("delivery_address")
    @classmethod
    def strip_address(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("delivery_address cannot be blank.")
        return cleaned


class LoginRequest(BaseModel):
    """Payload for POST /api/auth/login."""

    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class AuthTokenResponse(BaseModel):
    """Response returned on successful signup or login."""

    token: str
    token_type: str = "bearer"
    expires_at: datetime
    user: UserMeResponse


class ProfileUpdateRequest(BaseModel):
    """Partial update payload for PATCH /api/auth/me."""

    model_config = ConfigDict(extra="forbid")

    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    city: str | None = None
    diet: DietType | None = None
    allergens: list[str] | None = None
    default_budget: int | None = Field(default=None, gt=0)
    delivery_address: str | None = Field(default=None, min_length=3, max_length=500)
    lat: float | None = Field(default=None, ge=-90.0, le=90.0)
    lng: float | None = Field(default=None, ge=-180.0, le=180.0)

    @field_validator("city")
    @classmethod
    def validate_city(cls, value: str | None) -> str | None:
        return normalize_city(value) if value is not None else None

    @field_validator("allergens")
    @classmethod
    def validate_allergens(cls, value: list[str] | None) -> list[str] | None:
        return normalize_allergens(value) if value is not None else None


class EvalTokenRequest(BaseModel):
    """Direct unwrapped JSON profile accepted by POST /api/eval/token.

    Extra fields are forbidden so accidentally wrapped payloads like {"profile": {...}}
    fail validation cleanly.
    """

    model_config = ConfigDict(extra="forbid")

    diet: DietType
    allergens: list[str] = Field(default_factory=list)
    city: str
    budget: int = Field(default=500, gt=0)

    @field_validator("city")
    @classmethod
    def validate_city(cls, value: str) -> str:
        return normalize_city(value)

    @field_validator("allergens")
    @classmethod
    def validate_allergens(cls, value: list[str]) -> list[str]:
        return normalize_allergens(value)


class EvalTokenResponse(BaseModel):
    """Exact response shape required for POST /api/eval/token: {"token": "..."}."""

    token: str
