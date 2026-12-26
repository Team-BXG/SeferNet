from datetime import datetime
import uuid
from pydantic import BaseModel, Field, model_validator
from app.models.enums import EventCategory, EventStatus, RSVPStatus
from app.schemas.common import AuthorSummary, ORMModel


class EventCreate(BaseModel):
    neighborhood_id: uuid.UUID | None = None
    category: EventCategory = EventCategory.CLEANUP
    title: str = Field(min_length=3, max_length=180)
    description: str = Field(min_length=8, max_length=3000)
    venue_name: str = Field(min_length=2, max_length=180)
    approx_lat: float | None = None
    approx_lng: float | None = None
    start_at: datetime
    end_at: datetime

    @model_validator(mode="after")
    def validate_dates(self):
        if self.end_at <= self.start_at:
            raise ValueError("Event end time must be after start time.")
        return self


class EventUpdate(BaseModel):
    category: EventCategory | None = None
    title: str | None = Field(default=None, min_length=3, max_length=180)
    description: str | None = Field(default=None, min_length=8, max_length=3000)
    venue_name: str | None = Field(default=None, min_length=2, max_length=180)
    start_at: datetime | None = None
    end_at: datetime | None = None
    status: EventStatus | None = None


class EventRSVPRequest(BaseModel):
    rsvp_status: RSVPStatus


class EventOut(ORMModel):
    id: uuid.UUID
    neighborhood_id: uuid.UUID
    organizer: AuthorSummary
    category: EventCategory
    title: str
    description: str
    venue_name: str
    approx_lat: float | None = None
    approx_lng: float | None = None
    start_at: datetime
    end_at: datetime
    status: EventStatus
    going_count: int = 0
    interested_count: int = 0
    my_rsvp: RSVPStatus | None = None
    created_at: datetime
    updated_at: datetime
