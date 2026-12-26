from datetime import datetime, timezone
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.permissions import AuthContext, ensure_same_neighborhood, require_roles
from app.models.enums import AccountStatus, MembershipRole, NotificationType, VerificationStatus
from app.models.neighborhood import CommunityMembership, Neighborhood
from app.models.user import User
from app.schemas.neighborhood import MembershipAdminOut, MembershipDecisionRequest, MembershipRoleUpdateRequest
from app.services.audit_service import record_audit_log
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/v1/admin", tags=["Neighborhood Administration"])


def _serialize_membership(db: Session, m: CommunityMembership) -> MembershipAdminOut:
    u = db.get(User, m.user_id)
    n = db.get(Neighborhood, m.neighborhood_id)
    return MembershipAdminOut(
        id=m.id,
        user_id=m.user_id,
        user_name=u.full_name if u else "Unknown",
        user_email=u.email if u else None,
        user_phone=u.phone_number if u else None,
        neighborhood_id=m.neighborhood_id,
        neighborhood_name=n.name if n else "Unknown",
        role=m.role,
        verification_status=m.verification_status,
        is_primary=m.is_primary,
        request_note=m.request_note,
        decision_reason=m.decision_reason,
        reviewed_at=m.reviewed_at,
        created_at=m.created_at,
    )


@router.get("/memberships", response_model=list[MembershipAdminOut])
def list_neighborhood_memberships(
    verification_status: VerificationStatus | None = Query(default=None),
    ctx: AuthContext = Depends(require_roles(MembershipRole.NEIGHBORHOOD_ADMIN, MembershipRole.SYSTEM_ADMIN)),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    stmt = select(CommunityMembership).where(CommunityMembership.neighborhood_id == ctx.neighborhood.id)
    if verification_status is not None:
        stmt = stmt.where(CommunityMembership.verification_status == verification_status)
    rows = db.scalars(stmt.order_by(CommunityMembership.created_at.desc())).all()
    return [_serialize_membership(db, m) for m in rows]


@router.patch("/memberships/{membership_id}/decision", response_model=MembershipAdminOut)
def decide_membership(
    membership_id: uuid.UUID,
    payload: MembershipDecisionRequest,
    ctx: AuthContext = Depends(require_roles(MembershipRole.NEIGHBORHOOD_ADMIN, MembershipRole.SYSTEM_ADMIN)),
    db: Session = Depends(get_db),
):
    m = db.get(CommunityMembership, membership_id)
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Membership record not found.")
    ensure_same_neighborhood(m.neighborhood_id, ctx)
    if m.user_id == ctx.user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot modify your own membership status.")

    m.verification_status = payload.verification_status
    m.decision_reason = payload.reason.strip()
    m.reviewed_by = ctx.user.id
    m.reviewed_at = datetime.now(timezone.utc)

    target_user = db.get(User, m.user_id)
    if target_user:
        if payload.verification_status == VerificationStatus.APPROVED:
            target_user.account_status = AccountStatus.ACTIVE
        elif payload.verification_status == VerificationStatus.SUSPENDED:
            # Only downgrade if they have no other approved memberships
            other_approved = db.scalars(
                select(CommunityMembership).where(
                    CommunityMembership.user_id == target_user.id,
                    CommunityMembership.id != m.id,
                    CommunityMembership.verification_status == VerificationStatus.APPROVED,
                )
            ).first()
            if not other_approved and target_user.account_status == AccountStatus.ACTIVE:
                target_user.account_status = AccountStatus.UNVERIFIED

    record_audit_log(
        db,
        neighborhood_id=m.neighborhood_id,
        actor_id=ctx.user.id,
        action_type=f"MEMBERSHIP_{payload.verification_status.value}",
        target_type="MEMBERSHIP",
        target_id=m.id,
        reason=payload.reason.strip(),
        extra_data={"user_id": str(m.user_id)},
    )
    create_notification(
        db,
        user_id=m.user_id,
        neighborhood_id=m.neighborhood_id,
        notification_type=NotificationType.MEMBERSHIP,
        title=f"Neighborhood Membership {payload.verification_status.value.title()}",
        body=f"Your membership status is now {payload.verification_status.value}. Note: {m.decision_reason}",
        target_type="MEMBERSHIP",
        target_id=m.id,
    )
    db.commit()
    db.refresh(m)
    return _serialize_membership(db, m)


@router.patch("/memberships/{membership_id}/role", response_model=MembershipAdminOut)
def assign_neighborhood_role(
    membership_id: uuid.UUID,
    payload: MembershipRoleUpdateRequest,
    ctx: AuthContext = Depends(require_roles(MembershipRole.NEIGHBORHOOD_ADMIN, MembershipRole.SYSTEM_ADMIN)),
    db: Session = Depends(get_db),
):
    m = db.get(CommunityMembership, membership_id)
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Membership record not found.")
    ensure_same_neighborhood(m.neighborhood_id, ctx)
    if m.verification_status != VerificationStatus.APPROVED:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only approved members can be assigned roles.")
    if payload.role == MembershipRole.SYSTEM_ADMIN and ctx.role != MembershipRole.SYSTEM_ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only System Admin can assign SYSTEM_ADMIN.")

    previous_role = m.role
    m.role = payload.role
    record_audit_log(
        db,
        neighborhood_id=m.neighborhood_id,
        actor_id=ctx.user.id,
        action_type="ROLE_ASSIGNED",
        target_type="MEMBERSHIP",
        target_id=m.id,
        reason=payload.reason.strip(),
        extra_data={"previous_role": previous_role.value, "new_role": payload.role.value, "user_id": str(m.user_id)},
    )
    create_notification(
        db,
        user_id=m.user_id,
        neighborhood_id=m.neighborhood_id,
        notification_type=NotificationType.MEMBERSHIP,
        title="Neighborhood Role Updated",
        body=f"Your neighborhood role is now {payload.role.value.replace('_', ' ').title()}.",
        target_type="MEMBERSHIP",
        target_id=m.id,
    )
    db.commit()
    db.refresh(m)
    return _serialize_membership(db, m)
