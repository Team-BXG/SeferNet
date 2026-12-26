from datetime import datetime, timedelta, timezone
import re
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.core.database import get_db
from app.core.permissions import (
    AuthContext,
    ensure_same_neighborhood,
    get_verified_context,
    require_active_posting_privilege,
)
from app.models.enums import LostFoundCategory, LostFoundStatus, LostFoundType, MembershipRole, NotificationType
from app.models.lost_found import LostFoundReport
from app.schemas.common import PaginatedResponse
from app.schemas.lost_found import LostFoundCreate, LostFoundOut, LostFoundStatusUpdate
from app.services.helpers import build_author_summary, fuzz_coordinate
from app.services.lost_found_service import expire_stale_lost_found_reports
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/v1/lost-found", tags=["Lost & Found"])

VALID_TRANSITIONS: dict[LostFoundStatus, set[LostFoundStatus]] = {
    LostFoundStatus.OPEN: {LostFoundStatus.CLAIMED, LostFoundStatus.RESOLVED, LostFoundStatus.EXPIRED},
    LostFoundStatus.CLAIMED: {LostFoundStatus.OPEN, LostFoundStatus.RESOLVED},
    LostFoundStatus.RESOLVED: set(),
    LostFoundStatus.EXPIRED: {LostFoundStatus.OPEN},
    LostFoundStatus.HIDDEN: set(),
}


def _redact_sensitive_numbers(text: str, category: LostFoundCategory) -> str:
    """Protect ID numbers / card digits in public text (BR-015)."""
    if category == LostFoundCategory.ID_DOCUMENTS:
        return re.sub(r"\b\d{6,}\b", "[REDACTED-ID]", text)
    return re.sub(r"\b\d{10,}\b", "[REDACTED-NUM]", text)


def _serialize_lf(db: Session, item: LostFoundReport) -> LostFoundOut:
    return LostFoundOut(
        id=item.id,
        neighborhood_id=item.neighborhood_id,
        reporter=build_author_summary(db, item.reporter_id, item.neighborhood_id),
        report_type=item.report_type,
        item_category=item.item_category,
        title=item.title,
        description=item.description,
        area_text=item.area_text,
        incident_date=item.incident_date,
        approx_lat=fuzz_coordinate(item.approx_lat),
        approx_lng=fuzz_coordinate(item.approx_lng),
        image_url=item.image_url,
        ownership_prompt=item.ownership_prompt,
        lifecycle_status=item.lifecycle_status,
        expires_at=item.expires_at,
        resolved_at=item.resolved_at,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


@router.get("", response_model=PaginatedResponse[LostFoundOut])
def list_lost_found(
    report_type: LostFoundType | None = Query(default=None),
    item_category: LostFoundCategory | None = Query(default=None),
    lifecycle_status: LostFoundStatus | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    expire_stale_lost_found_reports(db, ctx.neighborhood.id)

    stmt = select(LostFoundReport).where(
        LostFoundReport.neighborhood_id == ctx.neighborhood.id,
        LostFoundReport.lifecycle_status != LostFoundStatus.HIDDEN,
    )
    if report_type is not None:
        stmt = stmt.where(LostFoundReport.report_type == report_type)
    if item_category is not None:
        stmt = stmt.where(LostFoundReport.item_category == item_category)
    if lifecycle_status is not None:
        stmt = stmt.where(LostFoundReport.lifecycle_status == lifecycle_status)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(LostFoundReport.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return PaginatedResponse(
        items=[_serialize_lf(db, r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
        has_next=(page * page_size) < total,
    )


@router.post("", response_model=LostFoundOut, status_code=status.HTTP_201_CREATED)
def create_lost_found(
    payload: LostFoundCreate,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    require_active_posting_privilege(ctx)
    settings = get_settings()
    now = datetime.now(timezone.utc)
    clean_desc = _redact_sensitive_numbers(payload.description.strip(), payload.item_category)
    item = LostFoundReport(
        neighborhood_id=ctx.neighborhood.id,
        reporter_id=ctx.user.id,
        report_type=payload.report_type,
        item_category=payload.item_category,
        title=payload.title.strip(),
        description=clean_desc,
        area_text=payload.area_text.strip(),
        incident_date=payload.incident_date or now,
        approx_lat=fuzz_coordinate(payload.approx_lat),
        approx_lng=fuzz_coordinate(payload.approx_lng),
        image_url=payload.image_url,
        ownership_prompt=payload.ownership_prompt.strip() if payload.ownership_prompt else None,
        expires_at=now + timedelta(days=settings.LOST_FOUND_EXPIRY_DAYS),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _serialize_lf(db, item)


@router.get("/{report_id}", response_model=LostFoundOut)
def get_lost_found(report_id: uuid.UUID, ctx: AuthContext = Depends(get_verified_context), db: Session = Depends(get_db)):
    item = db.get(LostFoundReport, report_id)
    if not item or item.lifecycle_status == LostFoundStatus.HIDDEN:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lost/found report not found.")
    ensure_same_neighborhood(item.neighborhood_id, ctx)
    return _serialize_lf(db, item)


@router.patch("/{report_id}/status", response_model=LostFoundOut)
def update_lost_found_status(
    report_id: uuid.UUID,
    payload: LostFoundStatusUpdate,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    item = db.get(LostFoundReport, report_id)
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lost/found report not found.")
    ensure_same_neighborhood(item.neighborhood_id, ctx)
    if item.reporter_id != ctx.user.id and ctx.role not in (
        MembershipRole.MODERATOR,
        MembershipRole.NEIGHBORHOOD_ADMIN,
        MembershipRole.SYSTEM_ADMIN,
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the reporter or moderator may update status.")

    allowed = VALID_TRANSITIONS.get(item.lifecycle_status, set())
    if payload.lifecycle_status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid lifecycle transition from {item.lifecycle_status.value} to {payload.lifecycle_status.value}.",
        )

    item.lifecycle_status = payload.lifecycle_status
    if payload.lifecycle_status == LostFoundStatus.RESOLVED:
        item.resolved_at = datetime.now(timezone.utc)
        create_notification(
            db,
            user_id=item.reporter_id,
            neighborhood_id=item.neighborhood_id,
            notification_type=NotificationType.LOST_FOUND,
            title="Lost & Found Report Resolved",
            body=f"Report '{item.title}' has been marked as RESOLVED.",
            target_type="LOST_FOUND",
            target_id=item.id,
        )
    db.commit()
    db.refresh(item)
    return _serialize_lf(db, item)
