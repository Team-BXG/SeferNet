import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.permissions import get_current_user
from app.models.enums import MembershipRole, NotificationType, VerificationStatus
from app.models.neighborhood import CommunityMembership, Neighborhood
from app.models.user import User
from app.schemas.auth import MembershipSummaryOut
from app.schemas.neighborhood import MembershipRequestCreate, NeighborhoodOut
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/v1/neighborhoods", tags=["Neighborhoods & Membership"])


@router.get("", response_model=list[NeighborhoodOut])
def list_neighborhoods(
    q: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    stmt = select(Neighborhood).where(Neighborhood.is_active.is_(True)).order_by(Neighborhood.city.asc(), Neighborhood.name.asc())
    if q and q.strip():
        pat = f"%{q.strip()}%"
        stmt = stmt.where(or_(Neighborhood.name.ilike(pat), Neighborhood.city.ilike(pat), Neighborhood.region.ilike(pat)))
    return [NeighborhoodOut.model_validate(n) for n in db.scalars(stmt).all()]


@router.get("/my-memberships", response_model=list[MembershipSummaryOut])
def get_my_memberships(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(CommunityMembership)
        .where(CommunityMembership.user_id == user.id)
        .order_by(CommunityMembership.is_primary.desc(), CommunityMembership.created_at.asc())
    ).all()
    out = []
    for m in rows:
        n = db.get(Neighborhood, m.neighborhood_id)
        if n:
            out.append(
                MembershipSummaryOut(
                    id=m.id,
                    neighborhood_id=m.neighborhood_id,
                    neighborhood_name=n.name,
                    neighborhood_city=n.city,
                    role=m.role,
                    verification_status=m.verification_status,
                    is_primary=m.is_primary,
                    decision_reason=m.decision_reason,
                    created_at=m.created_at,
                )
            )
    return out


@router.post("/{neighborhood_id}/join", response_model=MembershipSummaryOut, status_code=status.HTTP_201_CREATED)
def request_neighborhood_membership(
    neighborhood_id: uuid.UUID,
    payload: MembershipRequestCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    neighborhood = db.get(Neighborhood, neighborhood_id)
    if not neighborhood or not neighborhood.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Neighborhood not found.")

    existing = db.scalars(
        select(CommunityMembership).where(
            CommunityMembership.user_id == user.id,
            CommunityMembership.neighborhood_id == neighborhood_id,
        )
    ).first()
    if existing:
        if existing.verification_status == VerificationStatus.REJECTED:
            existing.verification_status = VerificationStatus.PENDING
            existing.request_note = payload.request_note
            existing.decision_reason = None
            db.commit()
            db.refresh(existing)
            membership = existing
        else:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Membership request already exists with status {existing.verification_status.value}.",
            )
    else:
        existing_count = len(db.scalars(select(CommunityMembership).where(CommunityMembership.user_id == user.id)).all())
        membership = CommunityMembership(
            user_id=user.id,
            neighborhood_id=neighborhood_id,
            role=MembershipRole.RESIDENT,
            verification_status=VerificationStatus.PENDING,
            is_primary=existing_count == 0,
            request_note=payload.request_note,
        )
        db.add(membership)
        db.commit()
        db.refresh(membership)

    admins = db.scalars(
        select(CommunityMembership).where(
            CommunityMembership.neighborhood_id == neighborhood_id,
            CommunityMembership.role == MembershipRole.NEIGHBORHOOD_ADMIN,
            CommunityMembership.verification_status == VerificationStatus.APPROVED,
        )
    ).all()
    for admin_m in admins:
        create_notification(
            db,
            user_id=admin_m.user_id,
            neighborhood_id=neighborhood_id,
            notification_type=NotificationType.MEMBERSHIP,
            title="New Membership Verification Request",
            body=f"{user.full_name} requested verified access to {neighborhood.name}.",
            target_type="MEMBERSHIP",
            target_id=membership.id,
        )
    db.commit()

    return MembershipSummaryOut(
        id=membership.id,
        neighborhood_id=neighborhood.id,
        neighborhood_name=neighborhood.name,
        neighborhood_city=neighborhood.city,
        role=membership.role,
        verification_status=membership.verification_status,
        is_primary=membership.is_primary,
        decision_reason=membership.decision_reason,
        created_at=membership.created_at,
    )
