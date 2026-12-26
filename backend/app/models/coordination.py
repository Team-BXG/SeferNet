from datetime import datetime, timezone
import uuid
from sqlalchemy import DateTime, Enum, ForeignKey, Index, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base
from app.models.enums import CoordinationCategory, CoordinationStatus, ParticipationResponseType


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class CoordinationNotice(Base):
    """Structured Edir, Ekub, funeral, cultural, volunteer, and mutual-aid coordination notices (strictly non-financial)."""

    __tablename__ = "coordination_notices"
    __table_args__ = (Index("ix_coord_neighborhood_created", "neighborhood_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    neighborhood_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("neighborhoods.id", ondelete="CASCADE"), nullable=False, index=True
    )
    coordinator_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    category: Mapped[CoordinationCategory] = mapped_column(
        Enum(CoordinationCategory, name="coordination_category_enum"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    organizer_name: Mapped[str] = mapped_column(String(120), nullable=False)
    event_datetime: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    venue_area: Mapped[str] = mapped_column(String(180), nullable=False)
    support_needed: Mapped[str | None] = mapped_column(String(300), nullable=True)
    contact_note: Mapped[str | None] = mapped_column(String(180), nullable=True)
    status: Mapped[CoordinationStatus] = mapped_column(
        Enum(CoordinationStatus, name="coordination_status_enum"), nullable=False, default=CoordinationStatus.ACTIVE
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    responses: Mapped[list["CoordinationResponse"]] = relationship(
        back_populates="notice", cascade="all, delete-orphan"
    )


class CoordinationResponse(Base):
    __tablename__ = "coordination_responses"
    __table_args__ = (UniqueConstraint("notice_id", "user_id", name="uq_coord_notice_user_response"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    notice_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("coordination_notices.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    response_type: Mapped[ParticipationResponseType] = mapped_column(
        Enum(ParticipationResponseType, name="participation_response_enum"), nullable=False
    )
    note: Mapped[str | None] = mapped_column(String(240), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    notice: Mapped["CoordinationNotice"] = relationship(back_populates="responses")
