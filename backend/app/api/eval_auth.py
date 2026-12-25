"""Evaluation token endpoint: POST /api/eval/token."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.auth import EvalTokenRequest, EvalTokenResponse
from app.services.auth_service import create_eval_token_user

router = APIRouter(prefix="/eval", tags=["evaluation"])


@router.post("/token", response_model=EvalTokenResponse)
def issue_eval_token(
    payload: EvalTokenRequest,
    db: Session = Depends(get_db),
) -> EvalTokenResponse:
    """Create a fresh isolated eval user from a direct JSON profile and return {"token": "..."}.

    Intentionally does NOT require user authentication so automated graders can provision
    clean per-intent accounts. Works identically as a Bearer token on REST and /mcp.
    """
    raw_token = create_eval_token_user(db, payload)
    return EvalTokenResponse(token=raw_token)
