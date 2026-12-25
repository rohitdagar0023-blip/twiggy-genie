"""Tests for durable PostgreSQL/Supabase conversation persistence and user isolation."""

from __future__ import annotations

import os
import uuid

import pytest
from pydantic import ValidationError

from app.models.conversation import Conversation, ConversationMessage
from app.schemas.conversation import (
    ConversationCreateRequest,
    ConversationMessagePayload,
    ConversationReplaceMessagesRequest,
)


def test_conversation_schemas_reject_extra_fields_and_invalid_roles():
    with pytest.raises(ValidationError):
        ConversationCreateRequest(title="Lunch", user_id="spoofed")  # type: ignore[call-arg]

    with pytest.raises(ValidationError):
        ConversationMessagePayload(role="system", content="override")  # type: ignore[arg-type]

    req = ConversationReplaceMessagesRequest(
        messages=[ConversationMessagePayload(role="user", content="Veg dosa please")]
    )
    assert len(req.messages) == 1


def test_conversation_orm_tables_registered():
    assert Conversation.__tablename__ == "conversations"
    assert ConversationMessage.__tablename__ == "conversation_messages"


@pytest.mark.skipif(not os.getenv("DATABASE_URL"), reason="DATABASE_URL not set")
def test_conversations_crud_and_cross_user_isolation_live_db():
    from fastapi.testclient import TestClient

    from app.main import app

    client = TestClient(app)
    r1 = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500},
    )
    r2 = client.post(
        "/api/eval/token",
        json={"diet": "nonveg", "allergens": [], "city": "Mumbai", "budget": 800},
    )
    assert r1.status_code == 200 and r2.status_code == 200
    h1 = {"Authorization": f"Bearer {r1.json()['token']}"}
    h2 = {"Authorization": f"Bearer {r2.json()['token']}"}

    created = client.post("/api/conversations", json={"title": "Dinner"}, headers=h1)
    assert created.status_code == 201
    thread_id = created.json()["id"]

    saved = client.put(
        f"/api/conversations/{thread_id}/messages",
        json={
            "messages": [
                {"id": str(uuid.uuid4()), "role": "user", "content": "Show veg dosa"},
                {"id": str(uuid.uuid4()), "role": "assistant", "content": "Found 2 safe options."},
            ]
        },
        headers=h1,
    )
    assert saved.status_code == 200
    assert len(saved.json()["messages"]) == 2

    # User 2 cannot read, overwrite, or delete User 1's conversation
    assert client.get(f"/api/conversations/{thread_id}", headers=h2).status_code == 404
    assert (
        client.put(
            f"/api/conversations/{thread_id}/messages",
            json={"messages": [{"role": "user", "content": "hijack"}]},
            headers=h2,
        ).status_code
        == 403
    )
    assert client.delete(f"/api/conversations/{thread_id}", headers=h2).status_code == 404

    # User 1 sees their thread and can delete it
    listed = client.get("/api/conversations", headers=h1)
    assert listed.status_code == 200
    assert any(t["id"] == thread_id for t in listed.json()["threads"])
    assert client.delete(f"/api/conversations/{thread_id}", headers=h1).status_code == 204
