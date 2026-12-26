from datetime import datetime
from typing import Generic, TypeVar
import uuid
from pydantic import BaseModel, ConfigDict

T = TypeVar("T")


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class PaginatedResponse(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int
    has_next: bool


class AuthorSummary(ORMModel):
    id: uuid.UUID
    full_name: str
    avatar_url: str | None = None
    reputation_score: int = 0
    role: str | None = None
    verified: bool = False


class StatusMessage(BaseModel):
    message: str
    detail: str | None = None
