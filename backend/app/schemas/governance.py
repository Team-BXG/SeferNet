from datetime import datetime
import uuid
from pydantic import BaseModel, Field
from app.models.enums import NotificationType, ReportReason, ReportStatus
from app.schemas.common import ORMModel


class NotificationOut(ORMModel):
    id: uuid.UUID
    notification_type: NotificationType
    title: str
    body: str
    target_type: str | None = None
    target_id: uuid.UUID | None = None
    is_read: bool
    created_at: datetime


class NotificationMarkReadRequest(BaseModel):
    notification_ids: list[uuid.UUID] | None = None
    mark_all: bool = False


class ModerationReportCreate(BaseModel):
    neighborhood_id: uuid.UUID | None = None
    target_type: str = Field(pattern="^(POST|SAFETY|MARKETPLACE|LOST_FOUND|COORDINATION|EVENT|MESSAGE|USER)$")
    target_id: uuid.UUID
    reason: ReportReason
    details: str | None = Field(default=None, max_length=1500)


class ModerationDecisionRequest(BaseModel):
    action: str = Field(pattern="^(DISMISS|HIDE_CONTENT|WARN_USER|SUSPEND_USER)$")
    reason: str = Field(min_length=4, max_length=500)


class ModerationReportOut(ORMModel):
    id: uuid.UUID
    neighborhood_id: uuid.UUID
    reporter_id: uuid.UUID
    reporter_name: str
    target_type: str
    target_id: uuid.UUID
    target_owner_id: uuid.UUID | None = None
    target_preview: str | None = None
    reason: ReportReason
    details: str | None = None
    status: ReportStatus
    decision_action: str | None = None
    decision_reason: str | None = None
    reviewed_by: uuid.UUID | None = None
    reviewed_at: datetime | None = None
    conflict_of_interest: bool = False
    created_at: datetime


class AuditLogOut(ORMModel):
    id: uuid.UUID
    neighborhood_id: uuid.UUID | None = None
    actor_id: uuid.UUID
    actor_name: str
    action_type: str
    target_type: str
    target_id: uuid.UUID
    reason: str
    extra_data: dict
    created_at: datetime
