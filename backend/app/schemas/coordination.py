from datetime import datetime
import uuid
from pydantic import BaseModel, Field, model_validator
from app.models.enums import CoordinationCategory, CoordinationStatus, ParticipationResponseType
from app.schemas.common import AuthorSummary, ORMModel

FORBIDDEN_FINANCIAL_TERMS = (
    "bank account",
    "iban",
    "telebirr pay",
    "send money",
    "escrow",
    "wallet deposit",
    "contribution fee payment",
)


class CoordinationNoticeCreate(BaseModel):
    neighborhood_id: uuid.UUID | None = None
    category: CoordinationCategory
    title: str = Field(min_length=3, max_length=180)
    description: str = Field(min_length=5, max_length=4000)
    organizer_name: str = Field(min_length=2, max_length=120)
    event_datetime: datetime | None = None
    venue_area: str = Field(min_length=2, max_length=180)
    support_needed: str | None = Field(default=None, max_length=300)
    contact_note: str | None = Field(default=None, max_length=180)

    @model_validator(mode="after")
    def enforce_non_financial_boundary(self):
        combined = f"{self.title} {self.description} {self.support_needed or ''}".lower()
        for term in FORBIDDEN_FINANCIAL_TERMS:
            if term in combined:
                raise ValueError(
                    "BR-011 violation: SeferNet cultural coordination notices cannot process or solicit in-app financial payments."
                )
        return self


class CoordinationNoticeUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=180)
    description: str | None = Field(default=None, min_length=5, max_length=4000)
    organizer_name: str | None = Field(default=None, min_length=2, max_length=120)
    event_datetime: datetime | None = None
    venue_area: str | None = Field(default=None, min_length=2, max_length=180)
    support_needed: str | None = Field(default=None, max_length=300)
    contact_note: str | None = Field(default=None, max_length=180)
    status: CoordinationStatus | None = None


class ParticipationResponseRequest(BaseModel):
    response_type: ParticipationResponseType
    note: str | None = Field(default=None, max_length=240)


class ParticipationResponseOut(ORMModel):
    id: uuid.UUID
    user_id: uuid.UUID
    user_name: str
    response_type: ParticipationResponseType
    note: str | None = None
    updated_at: datetime


class CoordinationNoticeOut(ORMModel):
    id: uuid.UUID
    neighborhood_id: uuid.UUID
    coordinator: AuthorSummary
    category: CoordinationCategory
    title: str
    description: str
    organizer_name: str
    event_datetime: datetime | None = None
    venue_area: str
    support_needed: str | None = None
    contact_note: str | None = None
    status: CoordinationStatus
    participating_count: int = 0
    interested_count: int = 0
    volunteering_count: int = 0
    my_response: ParticipationResponseType | None = None
    created_at: datetime
    updated_at: datetime
