from datetime import datetime
import uuid
from pydantic import BaseModel, Field
from app.models.enums import (
    SafetyIncidentType,
    SafetyLifecycleStatus,
    SafetyVerificationStatus,
    SeverityLevel,
)
from app.schemas.common import AuthorSummary, ORMModel


class SafetyReportCreate(BaseModel):
    neighborhood_id: uuid.UUID | None = None
    incident_type: SafetyIncidentType
    severity: SeverityLevel = SeverityLevel.MEDIUM
    title: str = Field(min_length=4, max_length=180)
    description: str = Field(min_length=12, max_length=3000)
    area_text: str = Field(min_length=2, max_length=180)
    approx_lat: float | None = None
    approx_lng: float | None = None
    image_url: str | None = None
    is_anonymous_public: bool = False


class SafetyReportReview(BaseModel):
    verification_status: SafetyVerificationStatus | None = None
    lifecycle_status: SafetyLifecycleStatus | None = None
    reason: str = Field(min_length=4, max_length=300)


class SafetyReportOut(ORMModel):
    id: uuid.UUID
    neighborhood_id: uuid.UUID
    reporter: AuthorSummary | None = None
    reporter_id: uuid.UUID | None = None
    incident_type: SafetyIncidentType
    severity: SeverityLevel
    title: str
    description: str
    area_text: str
    approx_lat: float | None = None
    approx_lng: float | None = None
    image_url: str | None = None
    is_anonymous_public: bool
    verification_status: SafetyVerificationStatus
    lifecycle_status: SafetyLifecycleStatus
    moderator_note: str | None = None
    reviewed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
