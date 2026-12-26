from datetime import datetime
import uuid
from pydantic import BaseModel, Field
from app.models.enums import MembershipRole, VerificationStatus
from app.schemas.common import ORMModel


class NeighborhoodOut(ORMModel):
    id: uuid.UUID
    name: str
    city: str
    region: str
    description: str | None = None
    center_lat: float
    center_lng: float
    is_active: bool


class MembershipRequestCreate(BaseModel):
    request_note: str | None = Field(default=None, max_length=300)


class MembershipDecisionRequest(BaseModel):
    verification_status: VerificationStatus
    reason: str = Field(min_length=3, max_length=300)


class MembershipRoleUpdateRequest(BaseModel):
    role: MembershipRole
    reason: str = Field(min_length=3, max_length=300)


class MembershipAdminOut(ORMModel):
    id: uuid.UUID
    user_id: uuid.UUID
    user_name: str
    user_email: str | None = None
    user_phone: str | None = None
    neighborhood_id: uuid.UUID
    neighborhood_name: str
    role: MembershipRole
    verification_status: VerificationStatus
    is_primary: bool
    request_note: str | None = None
    decision_reason: str | None = None
    reviewed_at: datetime | None = None
    created_at: datetime
