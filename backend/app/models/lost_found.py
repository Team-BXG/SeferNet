from datetime import datetime, timedelta, timezone
import uuid
from sqlalchemy import DateTime, Enum, Float, ForeignKey, Index, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base
from app.models.enums import LostFoundCategory, LostFoundStatus, LostFoundType


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def default_expiry() -> datetime:
    return utcnow() + timedelta(days=60)


class LostFoundReport(Base):
    __tablename__ = "lost_found_reports"
    __table_args__ = (Index("ix_lost_found_neighborhood_status", "neighborhood_id", "lifecycle_status"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    neighborhood_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("neighborhoods.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reporter_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    report_type: Mapped[LostFoundType] = mapped_column(
        Enum(LostFoundType, name="lost_found_type_enum"), nullable=False
    )
    item_category: Mapped[LostFoundCategory] = mapped_column(
        Enum(LostFoundCategory, name="lost_found_category_enum"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    area_text: Mapped[str] = mapped_column(String(180), nullable=False)
    incident_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    approx_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    approx_lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    image_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    ownership_prompt: Mapped[str | None] = mapped_column(String(240), nullable=True)
    lifecycle_status: Mapped[LostFoundStatus] = mapped_column(
        Enum(LostFoundStatus, name="lost_found_status_enum"),
        nullable=False,
        default=LostFoundStatus.OPEN,
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=default_expiry)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)
