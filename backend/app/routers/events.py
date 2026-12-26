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
)
from app.models.enums import EventCategory, EventStatus, MembershipRole, NotificationType, RSVPStatus
from app.models.event import CommunityEvent, EventRSVP
from app.schemas.common import PaginatedResponse
from app.schemas.event import EventCreate, EventOut, EventRSVPRequest, EventUpdate
from app.services.helpers import build_author_summary, fuzz_coordinate
from app.services.notification_service import create_notification, notify_neighborhood_residents

router = APIRouter(prefix="/api/v1/events", tags=["Events & Community Activities"])


def _serialize_event(db: Session, ev: CommunityEvent, current_user_id: uuid.UUID) -> EventOut:
    rsvps = db.scalars(select(EventRSVP).where(EventRSVP.event_id == ev.id)).all()
    going = sum(1 for r in rsvps if r.rsvp_status == RSVPStatus.GOING)
    interested = sum(1 for r in rsvps if r.rsvp_status == RSVPStatus.INTERESTED)
    mine = next((r.rsvp_status for r in rsvps if r.user_id == current_user_id), None)
    return EventOut(
        id=ev.id,
        neighborhood_id=ev.neighborhood_id,
        organizer=build_author_summary(db, ev.organizer_id, ev.neighborhood_id),
        category=ev.category,
        title=ev.title,
        description=ev.description,
        venue_name=ev.venue_name,
        approx_lat=fuzz_coordinate(ev.approx_lat),
        approx_lng=fuzz_coordinate(ev.approx_lng),
        start_at=ev.start_at,
        end_at=ev.end_at,
        status=ev.status,
        going_count=going,
        interested_count=interested,
        my_rsvp=mine,
        created_at=ev.created_at,
        updated_at=ev.updated_at,
    )


@router.get("", response_model=PaginatedResponse[EventOut])
def list_events(
    category: EventCategory | None = Query(default=None),
    status_filter: EventStatus | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    stmt = select(CommunityEvent).where(CommunityEvent.neighborhood_id == ctx.neighborhood.id)
    if category is not None:
        stmt = stmt.where(CommunityEvent.category == category)
    if status_filter is not None:
        stmt = stmt.where(CommunityEvent.status == status_filter)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(CommunityEvent.start_at.asc()).offset((page - 1) * page_size).limit(page_size)).all()
    return PaginatedResponse(
        items=[_serialize_event(db, e, ctx.user.id) for e in rows],
        total=total,
        page=page,
        page_size=page_size,
        has_next=(page * page_size) < total,
    )


@router.post("", response_model=EventOut, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreate,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    require_active_posting_privilege(ctx)
    ev = CommunityEvent(
        neighborhood_id=ctx.neighborhood.id,
        organizer_id=ctx.user.id,
        category=payload.category,
        title=payload.title.strip(),
        description=payload.description.strip(),
        venue_name=payload.venue_name.strip(),
        approx_lat=fuzz_coordinate(payload.approx_lat),
        approx_lng=fuzz_coordinate(payload.approx_lng),
        start_at=payload.start_at,
        end_at=payload.end_at,
    )
    db.add(ev)
    db.flush()
    notify_neighborhood_residents(
        db,
        neighborhood_id=ctx.neighborhood.id,
        exclude_user_id=ctx.user.id,
        notification_type=NotificationType.EVENT,
        title=f"Upcoming Event: {ev.title}",
        body=f"{ev.venue_name} • {ev.start_at.strftime('%Y-%m-%d %H:%M')}",
        target_type="EVENT",
        target_id=ev.id,
    )
    db.commit()
    db.refresh(ev)
    return _serialize_event(db, ev, ctx.user.id)


@router.get("/{event_id}", response_model=EventOut)
def get_event(event_id: uuid.UUID, ctx: AuthContext = Depends(get_verified_context), db: Session = Depends(get_db)):
    ev = db.get(CommunityEvent, event_id)
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    ensure_same_neighborhood(ev.neighborhood_id, ctx)
    return _serialize_event(db, ev, ctx.user.id)


@router.patch("/{event_id}", response_model=EventOut)
def update_event(
    event_id: uuid.UUID,
    payload: EventUpdate,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    ev = db.get(CommunityEvent, event_id)
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    ensure_same_neighborhood(ev.neighborhood_id, ctx)
    if ev.organizer_id != ctx.user.id and ctx.role not in (
        MembershipRole.COORDINATOR,
        MembershipRole.NEIGHBORHOOD_ADMIN,
        MembershipRole.SYSTEM_ADMIN,
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the organizer or admin may edit this event.")

    for field, val in payload.model_dump(exclude_none=True).items():
        setattr(ev, field, val.strip() if isinstance(val, str) else val)

    if ev.end_at <= ev.start_at:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="End time must be after start time.")

    if payload.status == EventStatus.CANCELED:
        for r in db.scalars(select(EventRSVP).where(EventRSVP.event_id == ev.id)).all():
            if r.user_id != ctx.user.id:
                create_notification(
                    db,
                    user_id=r.user_id,
                    neighborhood_id=ev.neighborhood_id,
                    notification_type=NotificationType.EVENT,
                    title=f"Event Canceled: {ev.title}",
                    body=f"'{ev.title}' at {ev.venue_name} has been canceled.",
                    target_type="EVENT",
                    target_id=ev.id,
                )
    db.commit()
    db.refresh(ev)
    return _serialize_event(db, ev, ctx.user.id)


@router.put("/{event_id}/rsvp", response_model=EventOut)
def upsert_rsvp(
    event_id: uuid.UUID,
    payload: EventRSVPRequest,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    ev = db.get(CommunityEvent, event_id)
    if not ev or ev.status == EventStatus.CANCELED:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Event unavailable for RSVP.")
    ensure_same_neighborhood(ev.neighborhood_id, ctx)

    existing = db.scalars(
        select(EventRSVP).where(EventRSVP.event_id == ev.id, EventRSVP.user_id == ctx.user.id)
    ).first()
    if existing:
        existing.rsvp_status = payload.rsvp_status
    else:
        db.add(EventRSVP(event_id=ev.id, user_id=ctx.user.id, rsvp_status=payload.rsvp_status))
    db.commit()
    return _serialize_event(db, ev, ctx.user.id)
