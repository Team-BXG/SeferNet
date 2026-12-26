from datetime import datetime, timedelta, timezone
import uuid
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload
from app.core.config import get_settings
from app.core.database import get_db
from app.core.permissions import get_current_user
from app.core.rate_limit import rate_limiter
from app.core.security import (
    JWTError,
    create_access_token,
    create_refresh_token,
    decode_token,
    generate_otp_code,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.enums import AccountStatus
from app.models.neighborhood import CommunityMembership
from app.models.user import PasswordResetToken, RefreshToken, User, UserPreference
from app.schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    LogoutRequest,
    MembershipSummaryOut,
    PasswordRecoveryRequest,
    PasswordRecoveryResponse,
    PasswordResetConfirmRequest,
    RefreshRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
    UserPreferenceOut,
)
from app.schemas.common import StatusMessage
from app.services.audit_service import record_audit_log

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])


def serialize_user(db: Session, user: User) -> UserOut:
    prefs = db.scalars(select(UserPreference).where(UserPreference.user_id == user.id)).first()
    memberships = db.scalars(
        select(CommunityMembership)
        .options(joinedload(CommunityMembership.neighborhood))
        .where(CommunityMembership.user_id == user.id)
        .order_by(CommunityMembership.is_primary.desc(), CommunityMembership.created_at.asc())
    ).all()
    return UserOut(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone_number=user.phone_number,
        avatar_url=user.avatar_url,
        bio=user.bio,
        account_status=user.account_status,
        preferred_language=user.preferred_language,
        reputation_score=user.reputation_score,
        post_count=user.post_count,
        must_change_password=user.must_change_password,
        created_at=user.created_at,
        preferences=UserPreferenceOut.model_validate(prefs) if prefs else None,
        memberships=[
            MembershipSummaryOut(
                id=m.id,
                neighborhood_id=m.neighborhood_id,
                neighborhood_name=m.neighborhood.name,
                neighborhood_city=m.neighborhood.city,
                role=m.role,
                verification_status=m.verification_status,
                is_primary=m.is_primary,
                decision_reason=m.decision_reason,
                created_at=m.created_at,
            )
            for m in memberships
        ],
    )


def _issue_tokens(db: Session, user: User) -> TokenResponse:
    access_token = create_access_token(str(user.id))
    refresh_token, jti, expires_at = create_refresh_token(str(user.id))
    db.add(RefreshToken(user_id=user.id, token_jti=jti, expires_at=expires_at))
    db.commit()
    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=serialize_user(db, user),
    )


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    conditions = []
    if payload.email:
        conditions.append(User.email == payload.email)
    if payload.phone_number:
        conditions.append(User.phone_number == payload.phone_number)

    existing = db.scalars(select(User).where(or_(*conditions))).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email or phone number already exists (BR-001).",
        )

    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email,
        phone_number=payload.phone_number,
        password_hash=hash_password(payload.password),
        account_status=AccountStatus.UNVERIFIED,
        preferred_language=payload.preferred_language,
    )
    db.add(user)
    db.flush()
    db.add(UserPreference(user_id=user.id, language=payload.preferred_language))
    record_audit_log(
        db,
        actor_id=user.id,
        action_type="USER_REGISTERED",
        target_type="USER",
        target_id=user.id,
        reason="New user account registered in UNVERIFIED state.",
    )
    return _issue_tokens(db, user)


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    ident = payload.identifier.strip().lower()
    client_key = f"login:{request.client.host if request.client else 'unknown'}:{ident}"
    rate_limiter.check(client_key, limit=15, window_seconds=900, error_message="Too many login attempts. Please wait 15 minutes.")

    user = db.scalars(
        select(User).where(or_(User.email == ident, User.phone_number == payload.identifier.strip()))
    ).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials.",
        )

    if user.account_status in (AccountStatus.SUSPENDED, AccountStatus.BANNED):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is {user.account_status.value.lower()}.",
        )
    return _issue_tokens(db, user)


@router.post("/refresh", response_model=TokenResponse)
def refresh_tokens(payload: RefreshRequest, db: Session = Depends(get_db)):
    try:
        decoded = decode_token(payload.refresh_token)
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired refresh token.")

    if decoded.get("type") != "refresh" or not decoded.get("jti") or not decoded.get("sub"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token payload.")

    stored = db.scalars(select(RefreshToken).where(RefreshToken.token_jti == decoded["jti"])).first()
    if not stored or stored.revoked or stored.expires_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token has been revoked or expired.")

    user = db.get(User, uuid.UUID(decoded["sub"]))
    if not user or user.account_status in (AccountStatus.SUSPENDED, AccountStatus.BANNED):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account unavailable.")

    stored.revoked = True
    return _issue_tokens(db, user)


@router.post("/logout", response_model=StatusMessage)
def logout(payload: LogoutRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if payload.refresh_token:
        try:
            decoded = decode_token(payload.refresh_token)
            jti = decoded.get("jti")
            if jti:
                stored = db.scalars(select(RefreshToken).where(RefreshToken.token_jti == jti, RefreshToken.user_id == user.id)).first()
                if stored:
                    stored.revoked = True
                    db.commit()
        except JWTError:
            pass
    else:
        tokens = db.scalars(select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked.is_(False))).all()
        for t in tokens:
            t.revoked = True
        db.commit()
    return StatusMessage(message="Logged out successfully.")


@router.post("/password-recovery", response_model=PasswordRecoveryResponse)
def request_password_recovery(payload: PasswordRecoveryRequest, db: Session = Depends(get_db)):
    ident = payload.identifier.strip().lower()
    user = db.scalars(
        select(User).where(or_(User.email == ident, User.phone_number == payload.identifier.strip()))
    ).first()
    if not user:
        return PasswordRecoveryResponse(
            message="If an account matches that identifier, a recovery code has been generated."
        )

    otp = generate_otp_code()
    token_row = PasswordResetToken(
        user_id=user.id,
        code_hash=hash_token(otp),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
    )
    db.add(token_row)
    db.commit()

    settings = get_settings()
    return PasswordRecoveryResponse(
        message="Password recovery code generated. Valid for 15 minutes.",
        dev_otp_preview=otp if settings.ENVIRONMENT == "development" else None,
    )


@router.post("/password-reset", response_model=StatusMessage)
def confirm_password_reset(payload: PasswordResetConfirmRequest, db: Session = Depends(get_db)):
    ident = payload.identifier.strip().lower()
    user = db.scalars(
        select(User).where(or_(User.email == ident, User.phone_number == payload.identifier.strip()))
    ).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid recovery request.")

    now = datetime.now(timezone.utc)
    reset_row = db.scalars(
        select(PasswordResetToken)
        .where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used.is_(False),
            PasswordResetToken.expires_at > now,
        )
        .order_by(PasswordResetToken.created_at.desc())
    ).first()

    if not reset_row or reset_row.code_hash != hash_token(payload.otp_code.strip()):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired OTP code.")

    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = False
    reset_row.used = True
    for rt in db.scalars(select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked.is_(False))).all():
        rt.revoked = True
    record_audit_log(
        db,
        actor_id=user.id,
        action_type="PASSWORD_RESET",
        target_type="USER",
        target_id=user.id,
        reason="Password reset completed via recovery OTP.",
    )
    db.commit()
    return StatusMessage(message="Password updated successfully. Please sign in with your new password.")


@router.post("/change-password", response_model=StatusMessage)
def change_password(
    payload: ChangePasswordRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")
    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = False
    for rt in db.scalars(select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked.is_(False))).all():
        rt.revoked = True
    db.commit()
    return StatusMessage(message="Password changed successfully.")
