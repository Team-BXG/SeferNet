from datetime import datetime
import uuid
from pydantic import BaseModel, Field
from app.models.enums import LostFoundCategory, LostFoundStatus, LostFoundType
from app.schemas.common import AuthorSummary, ORMModel


class LostFoundCreate(BaseModel):
    neighborhood_id: uuid.UUID | None = None
    report_type: LostFoundType
    item_category: LostFoundCategory = LostFoundCategory.OTHER
    title: str = Field(min_length=3, max_length=180)
    description: str = Field(min_length=8, max_length=3000)
    area_text: str = Field(min_length=2, max_length=180)
    incident_date: datetime | None = None
    approx_lat: float | None = None
    approx_lng: float | None = None
    image_url: str | None = None
    ownership_prompt: str | None = Field(default=None, max_length=240)


class LostFoundStatusUpdate(BaseModel):
    lifecycle_status: LostFoundStatus


class LostFoundOut(ORMModel):
    id: uuid.UUID
    neighborhood_id: uuid.UUID
    reporter: AuthorSummary
    report_type: LostFoundType
    item_category: LostFoundCategory
    title: str
    description: str
    area_text: str
    incident_date: datetime
    approx_lat: float | None = None
    approx_lng: float | None = None
    image_url: str | None = None
    ownership_prompt: str | None = None
    lifecycle_status: LostFoundStatus
    expires_at: datetime
    resolved_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
