from datetime import datetime, timezone
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.permissions import (
    AuthContext,
    enforce_no_conflict_of_interest,
    ensure_same_neighborhood,
    get_verified_context,
    require_active_posting_privilege,
    require_roles,
)
from app.core.rate_limit import rate_limiter
from app.models.enums import (
    MembershipRole,
    NotificationType,
    SafetyLifecycleStatus,
    SafetyVerificationStatus,
    SeverityLevel,
)
from app.models.safety import SafetyReport
from app.schemas.common import PaginatedResponse
from app.schemas.safety import SafetyReportCreate, SafetyReportOut, SafetyReportReview
from app.services.audit_service import record_audit_log
from app.services.helpers import build_author_summary, fuzz_coordinate
from app.services.notification_service import create_notification, notify_neighborhood_residents

router = APIRouter(prefix="/api/v1/safety-alerts", tags=["Neighborhood Safety"])


def _serialize_safety(db: Session, report: SafetyReport, viewer_ctx: AuthContext) -> SafetyReportOut:
    is_privileged = viewer_ctx.role in (
        MembershipRole.MODERATOR,
        MembershipRole.NEIGHBORHOOD_ADMIN,
        MembershipRole.SYSTEM_ADMIN,
    )
    hide_reporter = report.is_anonymous_public and not is_privileged and report.reporter_id != viewer_ctx.user.id
    return SafetyReportOut(
        id=report.id,
        neighborhood_id=report.neighborhood_id,
        reporter=None if hide_reporter else build_author_summary(db, report.reporter_id, report.neighborhood_id),
        reporter_id=None if hide_reporter else report.reporter_id,
        incident_type=report.incident_type,
        severity=report.severity,
        title=report.title,
        description=report.description,
        area_text=report.area_text,
        approx_lat=fuzz_coordinate(report.approx_lat),
        approx_lng=fuzz_coordinate(report.approx_lng),
        image_url=report.image_url,
        is_anonymous_public=report.is_anonymous_public,
        verification_status=report.verification_status,
        lifecycle_status=report.lifecycle_status,
        moderator_note=report.moderator_note,
        reviewed_at=report.reviewed_at,
        created_at=report.created_at,
        updated_at=report.updated_at,
    )


@router.get("", response_model=PaginatedResponse[SafetyReportOut])
def list_safety_alerts(
    verification_status: SafetyVerificationStatus | None = Query(default=None),
    lifecycle_status: SafetyLifecycleStatus | None = Query(default=None),
    mine_only: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    stmt = select(SafetyReport).where(SafetyReport.neighborhood_id == ctx.neighborhood.id)
    if mine_only:
        stmt = stmt.where(SafetyReport.reporter_id == ctx.user.id)
    else:
        stmt = stmt.where(SafetyReport.verification_status != SafetyVerificationStatus.DISMISSED)

    if verification_status is not None:
        stmt = stmt.where(SafetyReport.verification_status == verification_status)
    if lifecycle_status is not None:
        stmt = stmt.where(SafetyReport.lifecycle_status == lifecycle_status)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(SafetyReport.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return PaginatedResponse(
        items=[_serialize_safety(db, r, ctx) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
        has_next=(page * page_size) < total,
    )


@router.post("", response_model=SafetyReportOut, status_code=status.HTTP_201_CREATED)
def submit_safety_alert(
    payload: SafetyReportCreate,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    require_active_posting_privilege(ctx)
    rate_limiter.check(
        f"safety:{ctx.user.id}",
        limit=5,
        window_seconds=3600,
        error_message="BR-014: Safety alert rate limit reached (max 5 reports per hour).",
    )

    # BR-012: Resident-submitted safety reports always start UNVERIFIED
    report = SafetyReport(
        neighborhood_id=ctx.neighborhood.id,
        reporter_id=ctx.user.id,
        incident_type=payload.incident_type,
        severity=payload.severity,
        title=payload.title.strip(),
        description=payload.description.strip(),
        area_text=payload.area_text.strip(),
        approx_lat=fuzz_coordinate(payload.approx_lat),
        approx_lng=fuzz_coordinate(payload.approx_lng),
        image_url=payload.image_url,
        is_anonymous_public=payload.is_anonymous_public,
        verification_status=SafetyVerificationStatus.UNVERIFIED,
        lifecycle_status=SafetyLifecycleStatus.ACTIVE,
    )
    db.add(report)
    db.flush()

    if payload.severity in (SeverityLevel.HIGH, SeverityLevel.CRITICAL):
        notify_neighborhood_residents(
            db,
            neighborhood_id=ctx.neighborhood.id,
            exclude_user_id=ctx.user.id,
            notification_type=NotificationType.SAFETY_ALERT,
            title=f"Safety Alert ({payload.severity.value} • Unverified): {report.title}",
            body=f"Area: {report.area_text}. Awaiting moderator review.",
            target_type="SAFETY",
            target_id=report.id,
            force_critical=payload.severity == SeverityLevel.CRITICAL,
        )

    db.commit()
    db.refresh(report)
    return _serialize_safety(db, report, ctx)


@router.get("/{report_id}", response_model=SafetyReportOut)
def get_safety_alert(
    report_id: uuid.UUID,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    report = db.get(SafetyReport, report_id)
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Safety report not found.")
    ensure_same_neighborhood(report.neighborhood_id, ctx)
    if report.verification_status == SafetyVerificationStatus.DISMISSED and report.reporter_id != ctx.user.id and ctx.role not in (
        MembershipRole.MODERATOR,
        MembershipRole.NEIGHBORHOOD_ADMIN,
        MembershipRole.SYSTEM_ADMIN,
    ):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Safety report unavailable.")
    return _serialize_safety(db, report, ctx)


@router.patch("/{report_id}/review", response_model=SafetyReportOut)
def review_safety_alert(
    report_id: uuid.UUID,
    payload: SafetyReportReview,
    ctx: AuthContext = Depends(
        require_roles(
            MembershipRole.MODERATOR,
            MembershipRole.NEIGHBORHOOD_ADMIN,
            MembershipRole.SYSTEM_ADMIN,
        )
    ),
    db: Session = Depends(get_db),
):
    report = db.get(SafetyReport, report_id)
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Safety report not found.")
    ensure_same_neighborhood(report.neighborhood_id, ctx)
    enforce_no_conflict_of_interest(ctx.user.id, report.reporter_id, action_label="review your own safety report")

    if payload.verification_status is not None:
        report.verification_status = payload.verification_status
        if payload.verification_status == SafetyVerificationStatus.DISMISSED:
            report.lifecycle_status = SafetyLifecycleStatus.DISMISSED
    if payload.lifecycle_status is not None:
        report.lifecycle_status = payload.lifecycle_status

    report.moderator_note = payload.reason.strip()
    report.reviewed_by = ctx.user.id
    report.reviewed_at = datetime.now(timezone.utc)

    record_audit_log(
        db,
        neighborhood_id=report.neighborhood_id,
        actor_id=ctx.user.id,
        action_type="SAFETY_REPORT_REVIEWED",
        target_type="SAFETY",
        target_id=report.id,
        reason=payload.reason.strip(),
        extra_data={
            "verification_status": report.verification_status.value,
            "lifecycle_status": report.lifecycle_status.value,
        },
    )
    create_notification(
        db,
        user_id=report.reporter_id,
        neighborhood_id=report.neighborhood_id,
        notification_type=NotificationType.SAFETY_ALERT,
        title=f"Safety Report {report.verification_status.value.title()}",
        body=f"Your report '{report.title}' is now {report.verification_status.value} ({report.lifecycle_status.value}). Note: {report.moderator_note}",
        target_type="SAFETY",
        target_id=report.id,
    )
    db.commit()
    db.refresh(report)
    return _serialize_safety(db, report, ctx)
