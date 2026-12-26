import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.permissions import (
    AuthContext,
    ensure_same_neighborhood,
    get_verified_context,
    require_active_posting_privilege,
    require_roles,
)
from app.models.coordination import CoordinationNotice, CoordinationResponse
from app.models.enums import (
    CoordinationCategory,
    CoordinationStatus,
    MembershipRole,
    NotificationType,
    ParticipationResponseType,
)
from app.models.user import User
from app.schemas.common import PaginatedResponse
from app.schemas.coordination import (
    CoordinationNoticeCreate,
    CoordinationNoticeOut,
    CoordinationNoticeUpdate,
    ParticipationResponseOut,
    ParticipationResponseRequest,
)
from app.services.audit_service import record_audit_log
from app.services.helpers import build_author_summary
from app.services.notification_service import notify_neighborhood_residents

router = APIRouter(prefix="/api/v1/coordination", tags=["Edir, Ekub & Cultural Coordination"])


def _serialize_notice(db: Session, notice: CoordinationNotice, current_user_id: uuid.UUID) -> CoordinationNoticeOut:
    responses = db.scalars(select(CoordinationResponse).where(CoordinationResponse.notice_id == notice.id)).all()
    p_count = sum(1 for r in responses if r.response_type == ParticipationResponseType.PARTICIPATING)
    i_count = sum(1 for r in responses if r.response_type == ParticipationResponseType.INTERESTED)
    v_count = sum(1 for r in responses if r.response_type == ParticipationResponseType.VOLUNTEERING)
    mine = next((r.response_type for r in responses if r.user_id == current_user_id), None)
    return CoordinationNoticeOut(
        id=notice.id,
        neighborhood_id=notice.neighborhood_id,
        coordinator=build_author_summary(db, notice.coordinator_id, notice.neighborhood_id),
        category=notice.category,
        title=notice.title,
        description=notice.description,
        organizer_name=notice.organizer_name,
        event_datetime=notice.event_datetime,
        venue_area=notice.venue_area,
        support_needed=notice.support_needed,
        contact_note=notice.contact_note,
        status=notice.status,
        participating_count=p_count,
        interested_count=i_count,
        volunteering_count=v_count,
        my_response=mine,
        created_at=notice.created_at,
        updated_at=notice.updated_at,
    )


@router.get("", response_model=PaginatedResponse[CoordinationNoticeOut])
def list_coordination_notices(
    category: CoordinationCategory | None = Query(default=None),
    status_filter: CoordinationStatus | None = Query(default=None, alias="status"),
    mine_only: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    stmt = select(CoordinationNotice).where(
        CoordinationNotice.neighborhood_id == ctx.neighborhood.id,
        CoordinationNotice.status != CoordinationStatus.HIDDEN,
    )
    if category is not None:
        stmt = stmt.where(CoordinationNotice.category == category)
    if status_filter is not None:
        stmt = stmt.where(CoordinationNotice.status == status_filter)
    if mine_only:
        stmt = stmt.where(CoordinationNotice.coordinator_id == ctx.user.id)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(CoordinationNotice.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return PaginatedResponse(
        items=[_serialize_notice(db, n, ctx.user.id) for n in rows],
        total=total,
        page=page,
        page_size=page_size,
        has_next=(page * page_size) < total,
    )


@router.post("", response_model=CoordinationNoticeOut, status_code=status.HTTP_201_CREATED)
def create_coordination_notice(
    payload: CoordinationNoticeCreate,
    ctx: AuthContext = Depends(
        require_roles(
            MembershipRole.COORDINATOR,
            MembershipRole.NEIGHBORHOOD_ADMIN,
            MembershipRole.SYSTEM_ADMIN,
        )
    ),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    require_active_posting_privilege(ctx)
    notice = CoordinationNotice(
        neighborhood_id=ctx.neighborhood.id,
        coordinator_id=ctx.user.id,
        category=payload.category,
        title=payload.title.strip(),
        description=payload.description.strip(),
        organizer_name=payload.organizer_name.strip(),
        event_datetime=payload.event_datetime,
        venue_area=payload.venue_area.strip(),
        support_needed=payload.support_needed.strip() if payload.support_needed else None,
        contact_note=payload.contact_note.strip() if payload.contact_note else None,
    )
    db.add(notice)
    db.flush()
    record_audit_log(
        db,
        neighborhood_id=ctx.neighborhood.id,
        actor_id=ctx.user.id,
        action_type="COORDINATION_NOTICE_CREATED",
        target_type="COORDINATION",
        target_id=notice.id,
        reason=f"Published {notice.category.value} notice: {notice.title}",
    )
    notify_neighborhood_residents(
        db,
        neighborhood_id=ctx.neighborhood.id,
        exclude_user_id=ctx.user.id,
        notification_type=NotificationType.COORDINATION,
        title=f"{notice.category.value.replace('_', ' ').title()}: {notice.title}",
        body=f"{notice.venue_area} — {notice.description[:140]}",
        target_type="COORDINATION",
        target_id=notice.id,
    )
    db.commit()
    db.refresh(notice)
    return _serialize_notice(db, notice, ctx.user.id)


@router.get("/{notice_id}", response_model=CoordinationNoticeOut)
def get_coordination_notice(
    notice_id: uuid.UUID,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    notice = db.get(CoordinationNotice, notice_id)
    if not notice or notice.status == CoordinationStatus.HIDDEN:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Coordination notice not found.")
    ensure_same_neighborhood(notice.neighborhood_id, ctx)
    return _serialize_notice(db, notice, ctx.user.id)


@router.patch("/{notice_id}", response_model=CoordinationNoticeOut)
def update_coordination_notice(
    notice_id: uuid.UUID,
    payload: CoordinationNoticeUpdate,
    ctx: AuthContext = Depends(
        require_roles(
            MembershipRole.COORDINATOR,
            MembershipRole.NEIGHBORHOOD_ADMIN,
            MembershipRole.SYSTEM_ADMIN,
        )
    ),
    db: Session = Depends(get_db),
):
    notice = db.get(CoordinationNotice, notice_id)
    if not notice:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Coordination notice not found.")
    ensure_same_neighborhood(notice.neighborhood_id, ctx)
    if notice.coordinator_id != ctx.user.id and ctx.role not in (
        MembershipRole.NEIGHBORHOOD_ADMIN,
        MembershipRole.SYSTEM_ADMIN,
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only update your own coordination notices.")

    for field, val in payload.model_dump(exclude_none=True).items():
        setattr(notice, field, val.strip() if isinstance(val, str) else val)

    if payload.status is None and notice.status == CoordinationStatus.ACTIVE:
        notice.status = CoordinationStatus.UPDATED

    notify_neighborhood_residents(
        db,
        neighborhood_id=notice.neighborhood_id,
        exclude_user_id=ctx.user.id,
        notification_type=NotificationType.COORDINATION,
        title=f"Notice Updated: {notice.title}",
        body=f"Status: {notice.status.value} • Venue: {notice.venue_area}",
        target_type="COORDINATION",
        target_id=notice.id,
    )
    db.commit()
    db.refresh(notice)
    return _serialize_notice(db, notice, ctx.user.id)


@router.put("/{notice_id}/respond", response_model=CoordinationNoticeOut)
def respond_to_notice(
    notice_id: uuid.UUID,
    payload: ParticipationResponseRequest,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    notice = db.get(CoordinationNotice, notice_id)
    if not notice or notice.status in (CoordinationStatus.HIDDEN, CoordinationStatus.CANCELED):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Coordination notice unavailable.")
    ensure_same_neighborhood(notice.neighborhood_id, ctx)

    existing = db.scalars(
        select(CoordinationResponse).where(
            CoordinationResponse.notice_id == notice.id,
            CoordinationResponse.user_id == ctx.user.id,
        )
    ).first()
    if existing:
        existing.response_type = payload.response_type
        existing.note = payload.note.strip() if payload.note else None
    else:
        db.add(
            CoordinationResponse(
                notice_id=notice.id,
                user_id=ctx.user.id,
                response_type=payload.response_type,
                note=payload.note.strip() if payload.note else None,
            )
        )
    db.commit()
    return _serialize_notice(db, notice, ctx.user.id)


@router.get("/{notice_id}/responses", response_model=list[ParticipationResponseOut])
def list_notice_responses(
    notice_id: uuid.UUID,
    ctx: AuthContext = Depends(
        require_roles(
            MembershipRole.COORDINATOR,
            MembershipRole.NEIGHBORHOOD_ADMIN,
            MembershipRole.SYSTEM_ADMIN,
        )
    ),
    db: Session = Depends(get_db),
):
    notice = db.get(CoordinationNotice, notice_id)
    if not notice:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Coordination notice not found.")
    ensure_same_neighborhood(notice.neighborhood_id, ctx)
    if notice.coordinator_id != ctx.user.id and ctx.role not in (
        MembershipRole.NEIGHBORHOOD_ADMIN,
        MembershipRole.SYSTEM_ADMIN,
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the managing coordinator or admin may view responses.")

    rows = db.scalars(select(CoordinationResponse).where(CoordinationResponse.notice_id == notice.id)).all()
    out = []
    for r in rows:
        u = db.get(User, r.user_id)
        out.append(
            ParticipationResponseOut(
                id=r.id,
                user_id=r.user_id,
                user_name=u.full_name if u else "Resident",
                response_type=r.response_type,
                note=r.note,
                updated_at=r.updated_at,
            )
        )
    return out
