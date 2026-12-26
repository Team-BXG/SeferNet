from dataclasses import dataclass
import uuid
from fastapi import Depends, HTTPException, Header, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import JWTError, decode_token
from app.models.enums import AccountStatus, MembershipRole, VerificationStatus
from app.models.neighborhood import CommunityMembership, Neighborhood
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)

ROLE_RANK: dict[MembershipRole, int] = {
    MembershipRole.RESIDENT: 1,
    MembershipRole.COORDINATOR: 2,
    MembershipRole.MODERATOR: 3,
    MembershipRole.NEIGHBORHOOD_ADMIN: 4,
    MembershipRole.SYSTEM_ADMIN: 5,
}


@dataclass
class AuthContext:
    user: User
    membership: CommunityMembership | None = None
    neighborhood: Neighborhood | None = None

    @property
    def role(self) -> MembershipRole | None:
        return self.membership.role if self.membership else None


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        payload = decode_token(credentials.credentials)
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if payload.get("type") != "access" or not payload.get("sub"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token type.")

    try:
        user_id = uuid.UUID(payload["sub"])
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject.")

    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account not found.")

    if user.account_status in (AccountStatus.SUSPENDED, AccountStatus.BANNED):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is {user.account_status.value.lower()}. Contact neighborhood administration.",
        )
    return user


def resolve_neighborhood_membership(
    db: Session,
    user: User,
    neighborhood_id: uuid.UUID | None,
) -> tuple[CommunityMembership, Neighborhood]:
    """Resolve an approved membership for the requested neighborhood (or primary approved neighborhood)."""
    stmt = (
        select(CommunityMembership)
        .where(
            CommunityMembership.user_id == user.id,
            CommunityMembership.verification_status == VerificationStatus.APPROVED,
        )
        .order_by(CommunityMembership.is_primary.desc(), CommunityMembership.created_at.asc())
    )
    if neighborhood_id is not None:
        stmt = stmt.where(CommunityMembership.neighborhood_id == neighborhood_id)

    membership = db.scalars(stmt).first()
    if not membership:
        if neighborhood_id is not None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: you do not have an approved membership in this neighborhood.",
            )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Neighborhood verification required. Submit or await approval for your Kebele membership.",
        )

    neighborhood = db.get(Neighborhood, membership.neighborhood_id)
    if not neighborhood or not neighborhood.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Neighborhood not found or inactive.")
    return membership, neighborhood


def get_verified_context(
    neighborhood_id: uuid.UUID | None = Query(default=None),
    x_neighborhood_id: uuid.UUID | None = Header(default=None, alias="X-Neighborhood-Id"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AuthContext:
    target_nid = neighborhood_id or x_neighborhood_id
    membership, neighborhood = resolve_neighborhood_membership(db, user, target_nid)
    return AuthContext(user=user, membership=membership, neighborhood=neighborhood)


def require_roles(*allowed_roles: MembershipRole):
    def _checker(ctx: AuthContext = Depends(get_verified_context)) -> AuthContext:
        if not ctx.membership or ctx.membership.role not in allowed_roles:
            allowed_str = ", ".join(r.value for r in allowed_roles)
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Insufficient permissions. Required role: {allowed_str}.",
            )
        return ctx

    return _checker


def require_active_posting_privilege(ctx: AuthContext) -> None:
    if ctx.user.account_status == AccountStatus.RESTRICTED:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is temporarily restricted from publishing new content.",
        )


def enforce_no_conflict_of_interest(
    actor_id: uuid.UUID,
    subject_owner_id: uuid.UUID | None,
    action_label: str = "moderate",
) -> None:
    if subject_owner_id is not None and actor_id == subject_owner_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Conflict-of-interest block (BR-020): you cannot {action_label} your own content or account. "
                "Reassignment to another moderator or administrator is required."
            ),
        )


def ensure_same_neighborhood(resource_neighborhood_id: uuid.UUID, ctx: AuthContext) -> None:
    if not ctx.neighborhood or resource_neighborhood_id != ctx.neighborhood.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cross-neighborhood access is forbidden.",
        )
