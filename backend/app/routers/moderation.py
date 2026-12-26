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
    require_roles,
)
from app.models.coordination import CoordinationNotice
from app.models.enums import (
    AccountStatus,
    ContentStatus,
    CoordinationStatus,
    LostFoundStatus,
    MarketplaceStatus,
    MembershipRole,
    NotificationType,
    ReportStatus,
    SafetyLifecycleStatus,
    SafetyVerificationStatus,
)
from app.models.event import CommunityEvent
from app.models.governance import AuditLog, ModerationReport
from app.models.lost_found import LostFoundReport
from app.models.marketplace import MarketplaceListing
from app.models.post import CommunityPost
from app.models.safety import SafetyReport
from app.models.user import User
from app.schemas.common import PaginatedResponse
from app.schemas.governance import AuditLogOut, ModerationDecisionRequest, ModerationReportCreate, ModerationReportOut
from app.services.audit_service import record_audit_log
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/v1/moderation", tags=["Moderation & Governance"])


def _resolve_target_owner_and_preview(db: Session, target_type: str, target_id: uuid.UUID) -> tuple[uuid.UUID | None, str]:
    if target_type == "POST":
        p = db.get(CommunityPost, target_id)
        return (p.author_id, f"Post: {p.title}") if p else (None, "Unknown Post")
    if target_type == "SAFETY":
        s = db.get(SafetyReport, target_id)
        return (s.reporter_id, f"Safety: {s.title}") if s else (None, "Unknown Safety Alert")
    if target_type == "MARKETPLACE":
        m = db.get(MarketplaceListing, target_id)
        return (m.seller_id, f"Listing: {m.title}") if m else (None, "Unknown Listing")
    if target_type == "LOST_FOUND":
        lf = db.get(LostFoundReport, target_id)
        return (lf.reporter_id, f"Lost/Found: {lf.title}") if lf else (None, "Unknown Lost/Found")
    if target_type == "COORDINATION":
        c = db.get(CoordinationNotice, target_id)
        return (c.coordinator_id, f"Coordination: {c.title}") if c else (None, "Unknown Notice")
    if target_type == "EVENT":
        e = db.get(CommunityEvent, target_id)
        return (e.organizer_id, f"Event: {e.title}") if e else (None, "Unknown Event")
    if target_type == "USER":
        u = db.get(User, target_id)
        return (u.id, f"User: {u.full_name}") if u else (None, "Unknown User")
    return None, f"{target_type} ({target_id})"


@router.post("/reports", response_model=ModerationReportOut, status_code=status.HTTP_201_CREATED)
def submit_moderation_report(
    payload: ModerationReportCreate,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    existing = db.scalars(
        select(ModerationReport).where(
            ModerationReport.reporter_id == ctx.user.id,
            ModerationReport.target_type == payload.target_type,
            ModerationReport.target_id == payload.target_id,
            ModerationReport.status == ReportStatus.OPEN,
        )
    ).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="You already have an open report on this item.")

    owner_id, preview = _resolve_target_owner_and_preview(db, payload.target_type, payload.target_id)
    report = ModerationReport(
        neighborhood_id=ctx.neighborhood.id,
        reporter_id=ctx.user.id,
        target_type=payload.target_type,
        target_id=payload.target_id,
        target_owner_id=owner_id,
        reason=payload.reason,
        details=payload.details.strip() if payload.details else None,
        status=ReportStatus.OPEN,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return ModerationReportOut(
        id=report.id,
        neighborhood_id=report.neighborhood_id,
        reporter_id=report.reporter_id,
        reporter_name=ctx.user.full_name,
        target_type=report.target_type,
        target_id=report.target_id,
        target_owner_id=report.target_owner_id,
        target_preview=preview,
        reason=report.reason,
        details=report.details,
        status=report.status,
        conflict_of_interest=False,
        created_at=report.created_at,
    )


@router.get("/reports", response_model=PaginatedResponse[ModerationReportOut])
def list_moderation_reports(
    status_filter: ReportStatus | None = Query(default=None, alias="status"),
    target_type: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    ctx: AuthContext = Depends(
        require_roles(
            MembershipRole.MODERATOR,
            MembershipRole.NEIGHBORHOOD_ADMIN,
            MembershipRole.SYSTEM_ADMIN,
        )
    ),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    stmt = select(ModerationReport).where(ModerationReport.neighborhood_id == ctx.neighborhood.id)
    if status_filter is not None:
        stmt = stmt.where(ModerationReport.status == status_filter)
    if target_type:
        stmt = stmt.where(ModerationReport.target_type == target_type)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(ModerationReport.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()

    items: list[ModerationReportOut] = []
    for r in rows:
        reporter = db.get(User, r.reporter_id)
        _, preview = _resolve_target_owner_and_preview(db, r.target_type, r.target_id)
        coi = r.target_owner_id == ctx.user.id or r.reporter_id == ctx.user.id
        items.append(
            ModerationReportOut(
                id=r.id,
                neighborhood_id=r.neighborhood_id,
                reporter_id=r.reporter_id,
                reporter_name=reporter.full_name if reporter else "Resident",
                target_type=r.target_type,
                target_id=r.target_id,
                target_owner_id=r.target_owner_id,
                target_preview=preview,
                reason=r.reason,
                details=r.details,
                status=r.status,
                decision_action=r.decision_action,
                decision_reason=r.decision_reason,
                reviewed_by=r.reviewed_by,
                reviewed_at=r.reviewed_at,
                conflict_of_interest=coi,
                created_at=r.created_at,
            )
        )
    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        has_next=(page * page_size) < total,
    )


@router.post("/reports/{report_id}/decide", response_model=ModerationReportOut)
def adjudicate_report(
    report_id: uuid.UUID,
    payload: ModerationDecisionRequest,
    ctx: AuthContext = Depends(
        require_roles(
            MembershipRole.MODERATOR,
            MembershipRole.NEIGHBORHOOD_ADMIN,
            MembershipRole.SYSTEM_ADMIN,
        )
    ),
    db: Session = Depends(get_db),
):
    report = db.get(ModerationReport, report_id)
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Moderation report not found.")
    ensure_same_neighborhood(report.neighborhood_id, ctx)

    # BR-020: Conflict-of-interest recusal
    enforce_no_conflict_of_interest(ctx.user.id, report.target_owner_id, action_label="adjudicate a report about your own content")
    enforce_no_conflict_of_interest(ctx.user.id, report.reporter_id, action_label="adjudicate a report you submitted")

    if report.status != ReportStatus.OPEN:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Report has already been adjudicated.")

    action = payload.action
    if action == "DISMISS":
        report.status = ReportStatus.DISMISSED
    else:
        report.status = ReportStatus.RESOLVED
        if action == "HIDE_CONTENT":
            if report.target_type == "POST":
                obj = db.get(CommunityPost, report.target_id)
                if obj:
                    obj.status = ContentStatus.HIDDEN
            elif report.target_type == "MARKETPLACE":
                obj = db.get(MarketplaceListing, report.target_id)
                if obj:
                    obj.listing_status = MarketplaceStatus.REMOVED
            elif report.target_type == "LOST_FOUND":
                obj = db.get(LostFoundReport, report.target_id)
                if obj:
                    obj.lifecycle_status = LostFoundStatus.HIDDEN
            elif report.target_type == "COORDINATION":
                obj = db.get(CoordinationNotice, report.target_id)
                if obj:
                    obj.status = CoordinationStatus.HIDDEN
            elif report.target_type == "SAFETY":
                obj = db.get(SafetyReport, report.target_id)
                if obj:
                    obj.verification_status = SafetyVerificationStatus.DISMISSED
                    obj.lifecycle_status = SafetyLifecycleStatus.DISMISSED
        elif action == "WARN_USER" and report.target_owner_id:
            target_u = db.get(User, report.target_owner_id)
            if target_u:
                target_u.account_status = AccountStatus.RESTRICTED
        elif action == "SUSPEND_USER" and report.target_owner_id:
            target_u = db.get(User, report.target_owner_id)
            if target_u:
                target_u.account_status = AccountStatus.SUSPENDED

    report.decision_action = action
    report.decision_reason = payload.reason.strip()
    report.reviewed_by = ctx.user.id
    report.reviewed_at = datetime.now(timezone.utc)

    record_audit_log(
        db,
        neighborhood_id=report.neighborhood_id,
        actor_id=ctx.user.id,
        action_type=f"MODERATION_{action}",
        target_type=report.target_type,
        target_id=report.target_id,
        reason=payload.reason.strip(),
        extra_data={"report_id": str(report.id)},
    )
    if report.target_owner_id:
        create_notification(
            db,
            user_id=report.target_owner_id,
            neighborhood_id=report.neighborhood_id,
            notification_type=NotificationType.MODERATION,
            title=f"Moderation Decision: {action.replace('_', ' ').title()}",
            body=f"Reason: {report.decision_reason}",
            target_type=report.target_type,
            target_id=report.target_id,
        )

    db.commit()
    db.refresh(report)
    reporter = db.get(User, report.reporter_id)
    _, preview = _resolve_target_owner_and_preview(db, report.target_type, report.target_id)
    return ModerationReportOut(
        id=report.id,
        neighborhood_id=report.neighborhood_id,
        reporter_id=report.reporter_id,
        reporter_name=reporter.full_name if reporter else "Resident",
        target_type=report.target_type,
        target_id=report.target_id,
        target_owner_id=report.target_owner_id,
        target_preview=preview,
        reason=report.reason,
        details=report.details,
        status=report.status,
        decision_action=report.decision_action,
        decision_reason=report.decision_reason,
        reviewed_by=report.reviewed_by,
        reviewed_at=report.reviewed_at,
        conflict_of_interest=False,
        created_at=report.created_at,
    )


@router.get("/audit-logs", response_model=PaginatedResponse[AuditLogOut])
def list_audit_logs(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=30, ge=1, le=50),
    ctx: AuthContext = Depends(
        require_roles(
            MembershipRole.MODERATOR,
            MembershipRole.NEIGHBORHOOD_ADMIN,
            MembershipRole.SYSTEM_ADMIN,
        )
    ),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    stmt = select(AuditLog).where(AuditLog.neighborhood_id == ctx.neighborhood.id)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(AuditLog.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    items = []
    for log in rows:
        actor = db.get(User, log.actor_id)
        items.append(
            AuditLogOut(
                id=log.id,
                neighborhood_id=log.neighborhood_id,
                actor_id=log.actor_id,
                actor_name=actor.full_name if actor else "System",
                action_type=log.action_type,
                target_type=log.target_type,
                target_id=log.target_id,
                reason=log.reason,
                extra_data=log.extra_data,
                created_at=log.created_at,
            )
        )
    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        has_next=(page * page_size) < total,
    )
