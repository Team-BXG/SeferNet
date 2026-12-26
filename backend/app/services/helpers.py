import math
import uuid
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models.enums import VerificationStatus
from app.models.neighborhood import CommunityMembership
from app.models.user import User
from app.schemas.common import AuthorSummary


def fuzz_coordinate(value: float | None, precision_decimals: int = 3) -> float | None:
    """Round coordinates to ~110m grid to avoid exposing exact residential home addresses (BR/NFR-005)."""
    if value is None:
        return None
    factor = 10**precision_decimals
    return math.floor(value * factor) / factor


def build_author_summary(db: Session, user_id: uuid.UUID, neighborhood_id: uuid.UUID | None = None) -> AuthorSummary:
    user = db.get(User, user_id)
    if not user:
        return AuthorSummary(id=user_id, full_name="Former Neighbor", verified=False)

    role_label: str | None = None
    verified = False
    if neighborhood_id is not None:
        membership = db.scalars(
            select(CommunityMembership).where(
                CommunityMembership.user_id == user_id,
                CommunityMembership.neighborhood_id == neighborhood_id,
            )
        ).first()
        if membership:
            role_label = membership.role.value
            verified = membership.verification_status == VerificationStatus.APPROVED
    return AuthorSummary(
        id=user.id,
        full_name=user.full_name,
        avatar_url=user.avatar_url,
        reputation_score=user.reputation_score,
        role=role_label,
        verified=verified,
    )
