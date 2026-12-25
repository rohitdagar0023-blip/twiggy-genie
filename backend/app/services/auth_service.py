"""Authentication, password hashing, opaque bearer token, and eval-user services."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
import hashlib
import secrets
import uuid

from pwdlib import PasswordHash
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import AccessToken, Address, User, UserProfile
from app.schemas.auth import (
    AddressCreateRequest,
    AddressResponse,
    EvalTokenRequest,
    LoginRequest,
    ProfileUpdateRequest,
    SignupRequest,
    UserMeResponse,
    UserProfileResponse,
)
from app.schemas.common import DietType

# Argon2id password hasher (recommended defaults from pwdlib).
_password_hasher = PasswordHash.recommended()

# Verified city-center coordinates computed from backend/data/restaurants.json
# (used ONLY for synthetic test-only delivery locations created by POST /api/eval/token).
SYNTHETIC_CITY_COORDS: dict[str, tuple[float, float]] = {
    "Bengaluru": (12.96800, 77.58710),
    "Mumbai": (19.05900, 72.87820),
    "Delhi": (28.62250, 77.21460),
    "Hyderabad": (17.38920, 78.48040),
    "Pune": (18.51160, 73.87450),
    "Chennai": (13.06890, 80.27470),
}

DEFAULT_USER_SCOPES: list[str] = ["commerce:read", "commerce:write", "mcp"]
DEFAULT_EVAL_SCOPES: list[str] = ["commerce:read", "commerce:write", "mcp"]


class AuthError(Exception):
    """Domain authentication error carrying an HTTP-friendly status code."""

    def __init__(self, message: str, status_code: int = 401) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


@dataclass(frozen=True)
class AuthenticatedPrincipal:
    """Identity resolved strictly from a validated bearer token hash."""

    user_id: uuid.UUID
    email: str
    role: str
    token_id: uuid.UUID
    token_type: str
    scopes: tuple[str, ...]


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against its stored Argon2id hash."""
    try:
        return _password_hasher.verify(password, password_hash)
    except Exception:
        return False


def generate_opaque_token() -> str:
    """Generate a cryptographically secure, unpredictable URL-safe bearer token."""
    return secrets.token_urlsafe(32)


def hash_token(raw_token: str) -> str:
    """Return the SHA-256 hex digest of a bearer token (only the hash is persisted)."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _issue_access_token(
    session: Session,
    user_id: uuid.UUID,
    token_type: str,
    scopes: list[str],
    expire_minutes: int | None = None,
) -> tuple[str, datetime]:
    settings = get_settings()
    ttl_minutes = expire_minutes if expire_minutes is not None else settings.jwt_expire_minutes
    now = _utc_now()
    expires_at = now + timedelta(minutes=ttl_minutes)

    raw_token = generate_opaque_token()
    token_row = AccessToken(
        id=uuid.uuid4(),
        jti_hash=hash_token(raw_token),
        user_id=user_id,
        token_type=token_type,
        scopes=scopes,
        issued_at=now,
        expires_at=expires_at,
    )
    session.add(token_row)
    session.flush()
    return raw_token, expires_at


def serialize_user_me(session: Session, user_id: uuid.UUID) -> UserMeResponse:
    """Load and serialize a user, their profile, and only their own addresses."""
    user = session.get(User, user_id)
    if user is None:
        raise AuthError("User not found.", status_code=404)

    profile = session.get(UserProfile, user_id)
    if profile is None:
        raise AuthError("User profile not found.", status_code=404)

    addresses = list(
        session.scalars(
            select(Address)
            .where(Address.user_id == user_id)
            .order_by(Address.is_default.desc(), Address.created_at.asc())
        )
    )
    serialized_addresses = [AddressResponse.model_validate(a) for a in addresses]
    default_address = next((a for a in serialized_addresses if a.is_default), None)

    return UserMeResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        profile=UserProfileResponse(
            diet=DietType(profile.diet),
            allergens=list(profile.allergens),
            city=profile.city,
            default_budget=profile.default_budget,
        ),
        addresses=serialized_addresses,
        default_address=default_address,
    )


def signup_user(session: Session, payload: SignupRequest) -> tuple[str, datetime, UserMeResponse]:
    """Create a new user, dietary profile, default delivery address, and hashed bearer token."""
    existing = session.scalar(select(User.id).where(User.email == payload.email))
    if existing is not None:
        raise AuthError("An account with this email already exists.", status_code=409)

    full_name = (payload.full_name or payload.email.split("@", 1)[0]).strip()
    user = User(
        id=uuid.uuid4(),
        email=payload.email,
        password_hash=hash_password(payload.password),
        full_name=full_name,
        role="user",
        is_active=True,
    )
    profile = UserProfile(
        user_id=user.id,
        diet=payload.diet.value,
        allergens=list(payload.allergens),
        city=payload.city,
        default_budget=payload.default_budget,
    )
    address = Address(
        id=uuid.uuid4(),
        user_id=user.id,
        label="Home",
        address_line=payload.delivery_address,
        city=payload.city,
        lat=payload.lat,
        lng=payload.lng,
        is_default=True,
    )

    session.add_all([user, profile, address])
    try:
        session.flush()
    except IntegrityError as exc:
        session.rollback()
        raise AuthError("An account with this email already exists.", status_code=409) from exc

    raw_token, expires_at = _issue_access_token(
        session=session,
        user_id=user.id,
        token_type="user",
        scopes=DEFAULT_USER_SCOPES,
    )
    session.commit()

    return raw_token, expires_at, serialize_user_me(session, user.id)


def login_user(session: Session, payload: LoginRequest) -> tuple[str, datetime, UserMeResponse]:
    """Verify credentials and issue a fresh unpredictable bearer token (stored hashed)."""
    user = session.scalar(select(User).where(User.email == payload.email))
    if user is None or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise AuthError("Invalid email or password.", status_code=401)

    raw_token, expires_at = _issue_access_token(
        session=session,
        user_id=user.id,
        token_type="user",
        scopes=DEFAULT_USER_SCOPES,
    )
    session.commit()

    return raw_token, expires_at, serialize_user_me(session, user.id)


def resolve_token_identity(session: Session, raw_token: str) -> AuthenticatedPrincipal:
    """Resolve an authenticated principal strictly from a bearer token's SHA-256 hash."""
    cleaned = raw_token.strip()
    if not cleaned:
        raise AuthError("Missing bearer token.", status_code=401)

    token_digest = hash_token(cleaned)
    row = session.execute(
        select(AccessToken, User)
        .join(User, User.id == AccessToken.user_id)
        .where(AccessToken.jti_hash == token_digest)
    ).first()

    if row is None:
        raise AuthError("Invalid bearer token.", status_code=401)

    token_row, user = row
    if token_row.revoked_at is not None:
        raise AuthError("Bearer token has been revoked.", status_code=401)

    expires_at = token_row.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    if expires_at <= _utc_now():
        raise AuthError("Bearer token has expired.", status_code=401)

    if not user.is_active:
        raise AuthError("User account is inactive.", status_code=401)

    return AuthenticatedPrincipal(
        user_id=user.id,
        email=user.email,
        role=user.role,
        token_id=token_row.id,
        token_type=token_row.token_type,
        scopes=tuple(token_row.scopes),
    )


def revoke_token(session: Session, raw_token: str) -> bool:
    """Revoke a bearer token by its hash so it can no longer be reused."""
    token_digest = hash_token(raw_token.strip())
    result = session.execute(
        update(AccessToken)
        .where(AccessToken.jti_hash == token_digest, AccessToken.revoked_at.is_(None))
        .values(revoked_at=_utc_now())
    )
    session.commit()
    return (result.rowcount or 0) > 0


def update_user_profile(
    session: Session,
    user_id: uuid.UUID,
    payload: ProfileUpdateRequest,
) -> UserMeResponse:
    """Apply partial updates to the authenticated user's profile and optional default address."""
    user = session.get(User, user_id)
    profile = session.get(UserProfile, user_id)
    if user is None or profile is None:
        raise AuthError("User not found.", status_code=404)

    fields_set = payload.model_fields_set

    if "full_name" in fields_set and payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if "city" in fields_set and payload.city is not None:
        profile.city = payload.city
    if "diet" in fields_set and payload.diet is not None:
        profile.diet = payload.diet.value
    if "allergens" in fields_set and payload.allergens is not None:
        profile.allergens = list(payload.allergens)
    if "default_budget" in fields_set:
        profile.default_budget = payload.default_budget

    # Update default delivery address only if the user explicitly provided address fields.
    addr_fields = {"delivery_address", "lat", "lng"} & fields_set
    if addr_fields:
        default_addr = session.scalar(
            select(Address)
            .where(Address.user_id == user_id, Address.is_default.is_(True))
            .limit(1)
        )
        if default_addr is None:
            if payload.delivery_address is None:
                raise AuthError(
                    "delivery_address is required when no default address exists.",
                    status_code=400,
                )
            default_addr = Address(
                id=uuid.uuid4(),
                user_id=user_id,
                label="Home",
                address_line=payload.delivery_address.strip(),
                city=profile.city,
                lat=payload.lat,
                lng=payload.lng,
                is_default=True,
            )
            session.add(default_addr)
        else:
            if "delivery_address" in fields_set and payload.delivery_address is not None:
                default_addr.address_line = payload.delivery_address.strip()
            if "city" in fields_set and payload.city is not None:
                default_addr.city = payload.city
            if "lat" in fields_set:
                default_addr.lat = payload.lat
            if "lng" in fields_set:
                default_addr.lng = payload.lng

    session.commit()
    return serialize_user_me(session, user_id)


def add_user_address(
    session: Session,
    user_id: uuid.UUID,
    payload: AddressCreateRequest,
) -> AddressResponse:
    """Create a delivery address strictly owned by `user_id`."""
    existing_default = session.scalar(
        select(Address.id)
        .where(Address.user_id == user_id, Address.is_default.is_(True))
        .limit(1)
    )
    make_default = payload.is_default or existing_default is None

    if make_default and existing_default is not None:
        session.execute(
            update(Address).where(Address.user_id == user_id).values(is_default=False)
        )

    address = Address(
        id=uuid.uuid4(),
        user_id=user_id,
        label=payload.label,
        address_line=payload.address_line,
        city=payload.city,
        lat=payload.lat,
        lng=payload.lng,
        is_default=make_default,
    )
    session.add(address)
    session.commit()
    session.refresh(address)
    return AddressResponse.model_validate(address)


def create_eval_token_user(session: Session, payload: EvalTokenRequest) -> str:
    """Create a fresh isolated eval user, profile, synthetic city location, and hashed token.

    Returns the raw opaque bearer token (never stored in plaintext).
    """
    unique_id = uuid.uuid4()
    lat, lng = SYNTHETIC_CITY_COORDS[payload.city]

    user = User(
        id=unique_id,
        email=f"eval-{unique_id.hex}@eval.twiggy.local",
        # Random unusable password — eval users authenticate exclusively via bearer token.
        password_hash=hash_password(secrets.token_urlsafe(32)),
        full_name=f"Eval User {unique_id.hex[:8]}",
        role="eval",
        is_active=True,
    )
    profile = UserProfile(
        user_id=unique_id,
        diet=payload.diet.value,
        allergens=list(payload.allergens),
        city=payload.city,
        default_budget=payload.budget,
    )
    # Test-only synthetic city delivery location (not a real street address).
    address = Address(
        id=uuid.uuid4(),
        user_id=unique_id,
        label="Eval Synthetic",
        address_line=f"Synthetic Eval Delivery Point, {payload.city}",
        city=payload.city,
        lat=lat,
        lng=lng,
        is_default=True,
    )

    session.add_all([user, profile, address])
    session.flush()

    raw_token, _expires_at = _issue_access_token(
        session=session,
        user_id=unique_id,
        token_type="eval",
        scopes=DEFAULT_EVAL_SCOPES,
    )
    session.commit()
    return raw_token
