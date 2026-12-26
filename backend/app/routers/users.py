import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.permissions import AuthContext, get_current_user, get_verified_context
from app.models.enums import VerificationStatus
from app.models.neighborhood import CommunityMembership
from app.models.user import User, UserBlock, UserPreference
from app.routers.auth import serialize_user
from app.schemas.auth import UserOut, UserPreferenceOut, UserPreferenceUpdate, UserProfileUpdate
from app.schemas.common import AuthorSummary, StatusMessage
from app.schemas.messaging import BlockUserRequest

router = APIRouter(prefix="/api/v1/users", tags=["Users & Preferences"])


@router.get("/me", response_model=UserOut)
def get_me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return serialize_user(db, user)


@router.patch("/me", response_model=UserOut)
def update_me(payload: UserProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.bio is not None:
        user.bio = payload.bio.strip()
    if payload.avatar_url is not None:
        user.avatar_url = payload.avatar_url.strip() or None
    if payload.preferred_language is not None:
        user.preferred_language = payload.preferred_language
        prefs = db.scalars(select(UserPreference).where(UserPreference.user_id == user.id)).first()
        if prefs:
            prefs.language = payload.preferred_language
    db.commit()
    db.refresh(user)
    return serialize_user(db, user)


@router.patch("/me/preferences", response_model=UserPreferenceOut)
def update_preferences(
    payload: UserPreferenceUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prefs = db.scalars(select(UserPreference).where(UserPreference.user_id == user.id)).first()
    if not prefs:
        prefs = UserPreference(user_id=user.id)
        db.add(prefs)
    for field, val in payload.model_dump(exclude_none=True).items():
        setattr(prefs, field, val)
    if payload.language is not None:
        user.preferred_language = payload.language
    db.commit()
    db.refresh(prefs)
    return UserPreferenceOut.model_validate(prefs)


@router.get("/neighbors", response_model=list[AuthorSummary])
def list_visible_neighbors(ctx: AuthContext = Depends(get_verified_context), db: Session = Depends(get_db)):
    assert ctx.neighborhood is not None
    rows = db.execute(
        select(User, CommunityMembership, UserPreference)
        .join(CommunityMembership, CommunityMembership.user_id == User.id)
        .outerjoin(UserPreference, UserPreference.user_id == User.id)
        .where(
            CommunityMembership.neighborhood_id == ctx.neighborhood.id,
            CommunityMembership.verification_status == VerificationStatus.APPROVED,
            User.id != ctx.user.id,
        )
        .order_by(User.full_name.asc())
    ).all()
    result = []
    for u, m, pref in rows:
        if pref and not pref.directory_visible:
            continue
        result.append(
            AuthorSummary(
                id=u.id,
                full_name=u.full_name,
                avatar_url=u.avatar_url,
                reputation_score=u.reputation_score,
                role=m.role.value,
                verified=True,
            )
        )
    return result


@router.get("/blocks", response_model=list[AuthorSummary])
def list_blocked_users(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    blocks = db.scalars(select(UserBlock).where(UserBlock.blocker_id == user.id)).all()
    results = []
    for b in blocks:
        target = db.get(User, b.blocked_id)
        if target:
            results.append(
                AuthorSummary(
                    id=target.id,
                    full_name=target.full_name,
                    avatar_url=target.avatar_url,
                    reputation_score=target.reputation_score,
                )
            )
    return results


@router.put("/{target_user_id}/block", response_model=StatusMessage)
def block_user(
    target_user_id: uuid.UUID,
    payload: BlockUserRequest | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if target_user_id == user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot block yourself.")
    target = db.get(User, target_user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    existing = db.scalars(
        select(UserBlock).where(UserBlock.blocker_id == user.id, UserBlock.blocked_id == target_user_id)
    ).first()
    if not existing:
        db.add(UserBlock(blocker_id=user.id, blocked_id=target_user_id, reason=payload.reason if payload else None))
        db.commit()
    return StatusMessage(message=f"{target.full_name} has been blocked.")


@router.delete("/{target_user_id}/block", response_model=StatusMessage)
def unblock_user(target_user_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    existing = db.scalars(
        select(UserBlock).where(UserBlock.blocker_id == user.id, UserBlock.blocked_id == target_user_id)
    ).first()
    if existing:
        db.delete(existing)
        db.commit()
    return StatusMessage(message="User unblocked.")
