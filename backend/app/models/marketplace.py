from datetime import datetime, timezone
from decimal import Decimal
import uuid
from sqlalchemy import Boolean, CheckConstraint, DateTime, Enum, Float, ForeignKey, Index, Numeric, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base
from app.models.enums import ListingType, MarketplaceStatus


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class MarketplaceListing(Base):
    __tablename__ = "marketplace_listings"
    __table_args__ = (
        CheckConstraint("price_etb IS NULL OR price_etb >= 0", name="ck_listing_nonnegative_price"),
        Index("ix_market_neighborhood_status", "neighborhood_id", "listing_status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    neighborhood_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("neighborhoods.id", ondelete="CASCADE"), nullable=False, index=True
    )
    seller_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    listing_type: Mapped[ListingType] = mapped_column(
        Enum(ListingType, name="listing_type_enum"), nullable=False, default=ListingType.GOODS
    )
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    price_etb: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    is_negotiable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    pickup_area: Mapped[str] = mapped_column(String(180), nullable=False)
    approx_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    approx_lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    image_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    listing_status: Mapped[MarketplaceStatus] = mapped_column(
        Enum(MarketplaceStatus, name="marketplace_status_enum"),
        nullable=False,
        default=MarketplaceStatus.AVAILABLE,
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)
