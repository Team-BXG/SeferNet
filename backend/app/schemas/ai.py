import uuid
from pydantic import BaseModel, Field


class AIQueryRequest(BaseModel):
    neighborhood_id: uuid.UUID | None = None
    query: str = Field(min_length=2, max_length=500)


class AICitationOut(BaseModel):
    source_type: str
    source_id: uuid.UUID
    title: str
    snippet: str
    created_at: str


class AIQueryResponse(BaseModel):
    available: bool
    answer: str
    citations: list[AICitationOut] = []
    notice: str | None = None
