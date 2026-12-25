"""Pydantic schemas for persistent multi-user Genie conversations."""

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ConversationMessagePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: UUID | None = None
    role: Literal["user", "assistant"]
    content: str = Field(max_length=32000)
    timestamp: datetime | None = None
    toolTraces: list[dict[str, Any]] | None = None
    dishes: list[dict[str, Any]] | None = None
    preview: dict[str, Any] | None = None
    error: str | None = Field(default=None, max_length=2000)


class ConversationCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(default="New conversation", max_length=120)


class ConversationReplaceMessagesRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, max_length=120)
    messages: list[ConversationMessagePayload] = Field(default_factory=list, max_length=200)


class ConversationMessageResponse(BaseModel):
    id: str
    role: Literal["user", "assistant"]
    content: str
    timestamp: str
    toolTraces: list[dict[str, Any]] | None = None
    dishes: list[dict[str, Any]] | None = None
    preview: dict[str, Any] | None = None
    error: str | None = None


class ConversationThreadResponse(BaseModel):
    id: str
    title: str
    createdAt: str
    messages: list[ConversationMessageResponse]


class ConversationListResponse(BaseModel):
    threads: list[ConversationThreadResponse]
