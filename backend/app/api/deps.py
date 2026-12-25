"""FastAPI authentication dependencies resolving identity strictly from bearer token."""

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.auth_service import (
    AuthenticatedPrincipal,
    AuthError,
    resolve_token_identity,
)


def extract_bearer_token(authorization_header: str | None) -> str:
    """Parse an Authorization: Bearer <token> header strictly."""
    if not authorization_header:
        raise AuthError("Authorization header missing.", status_code=401)
    parts = authorization_header.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise AuthError("Authorization header must use Bearer scheme.", status_code=401)
    return parts[1].strip()


def get_current_principal(
    request: Request,
    db: Session = Depends(get_db),
) -> AuthenticatedPrincipal:
    """Resolve authenticated identity from the incoming Bearer token hash."""
    try:
        raw_token = extract_bearer_token(request.headers.get("Authorization"))
        return resolve_token_identity(db, raw_token)
    except AuthError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
            headers={"WWW-Authenticate": "Bearer"} if exc.status_code == status.HTTP_401_UNAUTHORIZED else None,
        ) from exc
