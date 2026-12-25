"""Reusable multi-user conversation persistence service backed by PostgreSQL/Supabase."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, selectinload

from app.models.conversation import Conversation, ConversationMessage
from app.schemas.conversation import (
    ConversationMessagePayload,
    ConversationMessageResponse,
    ConversationThreadResponse,
)


def _derive_title(messages: list[ConversationMessagePayload], explicit: str | None) -> str:
    if explicit and explicit.strip():
        return explicit.strip()[:60]
    for msg in messages:
        if msg.role == "user" and msg.content.strip():
            return msg.content.strip()[:42]
    return "New conversation"


def _to_thread_response(conv: Conversation) -> ConversationThreadResponse:
    ordered = sorted(conv.messages, key=lambda m: m.seq)
    return ConversationThreadResponse(
        id=str(conv.id),
        title=conv.title,
        createdAt=conv.created_at.isoformat(),
        messages=[
            ConversationMessageResponse(
                id=str(m.id),
                role=m.role,  # type: ignore[arg-type]
                content=m.content,
                timestamp=m.created_at.isoformat(),
                toolTraces=m.tool_traces,
                dishes=m.dishes,
                preview=m.preview,
                error=m.error,
            )
            for m in ordered
        ],
    )


def list_user_conversations(db: Session, user_id: uuid.UUID) -> list[ConversationThreadResponse]:
    stmt = (
        select(Conversation)
        .options(selectinload(Conversation.messages))
        .where(Conversation.user_id == user_id)
        .order_by(Conversation.updated_at.desc(), Conversation.created_at.desc())
    )
    rows = db.scalars(stmt).all()
    return [_to_thread_response(c) for c in rows]


def get_user_conversation(
    db: Session, user_id: uuid.UUID, conversation_id: uuid.UUID
) -> ConversationThreadResponse | None:
    stmt = (
        select(Conversation)
        .options(selectinload(Conversation.messages))
        .where(Conversation.id == conversation_id, Conversation.user_id == user_id)
    )
    conv = db.scalar(stmt)
    return _to_thread_response(conv) if conv else None


def create_user_conversation(
    db: Session, user_id: uuid.UUID, title: str = "New conversation"
) -> ConversationThreadResponse:
    clean_title = (title.strip() or "New conversation")[:60]
    conv = Conversation(user_id=user_id, title=clean_title)
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return _to_thread_response(conv)


def replace_conversation_messages(
    db: Session,
    user_id: uuid.UUID,
    conversation_id: uuid.UUID,
    messages: list[ConversationMessagePayload],
    title: str | None = None,
) -> ConversationThreadResponse:
    """Atomically upsert a conversation owned by user_id and replace its ordered messages.

    Never allows overwriting another user's conversation ID: if conversation_id exists
    under a different user_id, raises PermissionError.
    """
    existing = db.scalar(select(Conversation).where(Conversation.id == conversation_id))
    if existing is not None and existing.user_id != user_id:
        raise PermissionError("Conversation belongs to another user.")

    now = datetime.now(UTC)
    if existing is None:
        conv = Conversation(
            id=conversation_id,
            user_id=user_id,
            title=_derive_title(messages, title),
            created_at=now,
            updated_at=now,
        )
        db.add(conv)
        db.flush()
    else:
        conv = existing
        if conv.title == "New conversation" or (title and title.strip()):
            conv.title = _derive_title(messages, title)
        conv.updated_at = now
        db.execute(delete(ConversationMessage).where(ConversationMessage.conversation_id == conv.id))
        db.flush()

    for seq, msg in enumerate(messages):
        db.add(
            ConversationMessage(
                id=msg.id or uuid.uuid4(),
                conversation_id=conv.id,
                seq=seq,
                role=msg.role,
                content=msg.content,
                tool_traces=msg.toolTraces,
                dishes=msg.dishes,
                preview=msg.preview,
                error=msg.error,
                created_at=msg.timestamp or now,
            )
        )

    db.commit()
    stmt = (
        select(Conversation)
        .options(selectinload(Conversation.messages))
        .where(Conversation.id == conv.id, Conversation.user_id == user_id)
    )
    reloaded = db.scalar(stmt)
    assert reloaded is not None
    return _to_thread_response(reloaded)


def delete_user_conversation(
    db: Session, user_id: uuid.UUID, conversation_id: uuid.UUID
) -> bool:
    conv = db.scalar(
        select(Conversation).where(
            Conversation.id == conversation_id, Conversation.user_id == user_id
        )
    )
    if conv is None:
        return False
    db.delete(conv)
    db.commit()
    return True
