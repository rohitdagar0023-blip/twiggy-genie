"""Authenticated REST endpoints for durable PostgreSQL/Supabase Genie conversations."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_principal
from app.database import get_db
from app.schemas.conversation import (
    ConversationCreateRequest,
    ConversationListResponse,
    ConversationReplaceMessagesRequest,
    ConversationThreadResponse,
)
from app.services.auth_service import AuthenticatedPrincipal
from app.services.conversation_service import (
    create_user_conversation,
    delete_user_conversation,
    get_user_conversation,
    list_user_conversations,
    replace_conversation_messages,
)

router = APIRouter(prefix="/conversations", tags=["conversations"])


@router.get("", response_model=ConversationListResponse)
def list_conversations(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> ConversationListResponse:
    return ConversationListResponse(threads=list_user_conversations(db, principal.user_id))


@router.post("", response_model=ConversationThreadResponse, status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: ConversationCreateRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> ConversationThreadResponse:
    return create_user_conversation(db, principal.user_id, title=payload.title)


@router.get("/{conversation_id}", response_model=ConversationThreadResponse)
def get_conversation(
    conversation_id: UUID,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> ConversationThreadResponse:
    thread = get_user_conversation(db, principal.user_id, conversation_id)
    if thread is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "conversation_not_found", "message": "Conversation not found."},
        )
    return thread


@router.put("/{conversation_id}/messages", response_model=ConversationThreadResponse)
def save_conversation_messages(
    conversation_id: UUID,
    payload: ConversationReplaceMessagesRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> ConversationThreadResponse:
    try:
        return replace_conversation_messages(
            db,
            principal.user_id,
            conversation_id,
            payload.messages,
            title=payload.title,
        )
    except PermissionError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "conversation_forbidden", "message": str(exc)},
        ) from exc


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_conversation(
    conversation_id: UUID,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> None:
    deleted = delete_user_conversation(db, principal.user_id, conversation_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "conversation_not_found", "message": "Conversation not found."},
        )
