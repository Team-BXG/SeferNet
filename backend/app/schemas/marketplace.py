from datetime import datetime
from decimal import Decimal
import uuid
from pydantic import BaseModel, Field
from app.models.enums import ListingType, MarketplaceStatus
from app.schemas.common import AuthorSummary, ORMModel


class MarketplaceListingCreate(BaseModel):
    neighborhood_id: uuid.UUID | None = None
    listing_type: ListingType = ListingType.GOODS
    category: str = Field(min_length=2, max_length=64)
    title: str = Field(min_length=3, max_length=180)
    description: str = Field(min_length=8, max_length=3000)
    price_etb: Decimal | None = Field(default=None, ge=0, le=10000000)
    is_negotiable: bool = True
    pickup_area: str = Field(min_length=2, max_length=180)
    approx_lat: float | None = None
    approx_lng: float | None = None
    image_url: str | None = None


class MarketplaceListingUpdate(BaseModel):
    category: str | None = Field(default=None, min_length=2, max_length=64)
    title: str | None = Field(default=None, min_length=3, max_length=180)
    description: str | None = Field(default=None, min_length=8, max_length=3000)
    price_etb: Decimal | None = Field(default=None, ge=0, le=10000000)
    is_negotiable: bool | None = None
    pickup_area: str | None = Field(default=None, min_length=2, max_length=180)
    image_url: str | None = None
    listing_status: MarketplaceStatus | None = None


class MarketplaceListingOut(ORMModel):
    id: uuid.UUID
    neighborhood_id: uuid.UUID
    seller: AuthorSummary
    listing_type: ListingType
    category: str
    title: str
    description: str
    price_etb: Decimal | None = None
    is_negotiable: bool
    pickup_area: str
    approx_lat: float | None = None
    approx_lng: float | None = None
    image_url: str | None = None
    listing_status: MarketplaceStatus
    created_at: datetime
    updated_at: datetime
