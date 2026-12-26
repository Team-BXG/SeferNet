from datetime import datetime
import uuid
from pydantic import BaseModel, Field
from app.models.enums import ChatCategory
from app.schemas.common import AuthorSummary, ORMModel


class ConversationCreate(BaseModel):
    neighborhood_id: uuid.UUID | None = None
    recipient_id: uuid.UUID
    category: ChatCategory = ChatCategory.GENERAL
    context_type: str | None = None
    context_id: uuid.UUID | None = None
    context_title: str | None = None
    initial_message: str | None = Field(default=None, min_length=1, max_length=2000)


class MessageCreate(BaseModel):
    body: str = Field(min_length=1, max_length=2000)
    attachment_url: str | None = None


class MessageOut(ORMModel):
    id: uuid.UUID
    conversation_id: uuid.UUID
    sender_id: uuid.UUID
    sender_name: str
    body: str
    attachment_url: str | None = None
    created_at: datetime


class ConversationOut(ORMModel):
    id: uuid.UUID
    neighborhood_id: uuid.UUID
    category: ChatCategory
    title: str | None = None
    context_type: str | None = None
    context_id: uuid.UUID | None = None
    context_title: str | None = None
    participant: AuthorSummary
    last_message: str | None = None
    last_message_at: datetime
    unread_count: int = 0
    is_blocked: bool = False


class BlockUserRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=200)
