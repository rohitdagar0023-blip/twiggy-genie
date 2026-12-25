"""REST endpoints for user signup, login, profile management, and delivery addresses."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_principal
from app.database import get_db
from app.schemas.auth import (
    AddressCreateRequest,
    AddressResponse,
    AuthTokenResponse,
    LoginRequest,
    ProfileUpdateRequest,
    SignupRequest,
    UserMeResponse,
)
from app.services.auth_service import (
    AuthenticatedPrincipal,
    AuthError,
    add_user_address,
    login_user,
    serialize_user_me,
    signup_user,
    update_user_profile,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/signup", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, db: Session = Depends(get_db)) -> AuthTokenResponse:
    """Register a new user with dietary profile, delivery address, and bearer token."""
    try:
        token, expires_at, user = signup_user(db, payload)
    except AuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    return AuthTokenResponse(token=token, expires_at=expires_at, user=user)


@router.post("/login", response_model=AuthTokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> AuthTokenResponse:
    """Authenticate an existing user and issue a fresh unpredictable bearer token."""
    try:
        token, expires_at, user = login_user(db, payload)
    except AuthError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    return AuthTokenResponse(token=token, expires_at=expires_at, user=user)


@router.get("/me", response_model=UserMeResponse)
def get_me(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> UserMeResponse:
    """Return the authenticated user's profile and addresses."""
    try:
        return serialize_user_me(db, principal.user_id)
    except AuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.patch("/me", response_model=UserMeResponse)
def patch_me(
    payload: ProfileUpdateRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> UserMeResponse:
    """Partially update the authenticated user's profile and/or default address."""
    try:
        return update_user_profile(db, principal.user_id, payload)
    except AuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.post("/addresses", response_model=AddressResponse, status_code=status.HTTP_201_CREATED)
def create_address(
    payload: AddressCreateRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> AddressResponse:
    """Add a new delivery address strictly owned by the authenticated user."""
    try:
        return add_user_address(db, principal.user_id, payload)
    except AuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
