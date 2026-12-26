from datetime import datetime, timezone
import uuid
from sqlalchemy import Boolean, DateTime, Enum, Float, ForeignKey, Index, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base
from app.models.enums import (
    SafetyIncidentType,
    SafetyLifecycleStatus,
    SafetyVerificationStatus,
    SeverityLevel,
)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class SafetyReport(Base):
    __tablename__ = "safety_reports"
    __table_args__ = (Index("ix_safety_neighborhood_created", "neighborhood_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    neighborhood_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("neighborhoods.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reporter_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    incident_type: Mapped[SafetyIncidentType] = mapped_column(
        Enum(SafetyIncidentType, name="safety_incident_type_enum"), nullable=False
    )
    severity: Mapped[SeverityLevel] = mapped_column(
        Enum(SeverityLevel, name="severity_level_enum"), nullable=False, default=SeverityLevel.MEDIUM
    )
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    area_text: Mapped[str] = mapped_column(String(180), nullable=False)
    approx_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    approx_lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    image_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_anonymous_public: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    verification_status: Mapped[SafetyVerificationStatus] = mapped_column(
        Enum(SafetyVerificationStatus, name="safety_verification_enum"),
        nullable=False,
        default=SafetyVerificationStatus.UNVERIFIED,
    )
    lifecycle_status: Mapped[SafetyLifecycleStatus] = mapped_column(
        Enum(SafetyLifecycleStatus, name="safety_lifecycle_enum"),
        nullable=False,
        default=SafetyLifecycleStatus.ACTIVE,
    )
    moderator_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)
