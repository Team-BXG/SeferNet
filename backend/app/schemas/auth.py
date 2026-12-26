from datetime import datetime
import uuid
from pydantic import BaseModel, Field, model_validator
from app.models.enums import AccountStatus, MembershipRole, VerificationStatus
from app.schemas.common import ORMModel


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str | None = Field(default=None, max_length=255)
    phone_number: str | None = Field(default=None, max_length=32)
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)
    preferred_language: str = Field(default="en", pattern="^(en|am)$")

    @model_validator(mode="after")
    def validate_contact_and_passwords(self):
        if not (self.email and self.email.strip()) and not (self.phone_number and self.phone_number.strip()):
            raise ValueError("Either an email address or a phone number is required.")
        if self.password != self.confirm_password:
            raise ValueError("Password and confirm password do not match.")
        if self.email:
            self.email = self.email.strip().lower()
        if self.phone_number:
            self.phone_number = self.phone_number.strip()
        return self


class LoginRequest(BaseModel):
    identifier: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str


class LogoutRequest(BaseModel):
    refresh_token: str | None = None


class PasswordRecoveryRequest(BaseModel):
    identifier: str = Field(min_length=3, max_length=255)


class PasswordResetConfirmRequest(BaseModel):
    identifier: str = Field(min_length=3, max_length=255)
    otp_code: str = Field(min_length=6, max_length=6)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)

    @model_validator(mode="after")
    def check_passwords(self):
        if self.new_password != self.confirm_password:
            raise ValueError("New password and confirm password do not match.")
        return self


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)

    @model_validator(mode="after")
    def check_passwords(self):
        if self.new_password != self.confirm_password:
            raise ValueError("New password and confirm password do not match.")
        return self


class UserPreferenceOut(ORMModel):
    language: str
    notify_messages: bool
    notify_comments: bool
    notify_events: bool
    notify_marketplace: bool
    notify_coordination: bool
    notify_safety: bool
    directory_visible: bool
    show_phone_to_neighbors: bool


class UserPreferenceUpdate(BaseModel):
    language: str | None = Field(default=None, pattern="^(en|am)$")
    notify_messages: bool | None = None
    notify_comments: bool | None = None
    notify_events: bool | None = None
    notify_marketplace: bool | None = None
    notify_coordination: bool | None = None
    notify_safety: bool | None = None
    directory_visible: bool | None = None
    show_phone_to_neighbors: bool | None = None


class MembershipSummaryOut(ORMModel):
    id: uuid.UUID
    neighborhood_id: uuid.UUID
    neighborhood_name: str
    neighborhood_city: str
    role: MembershipRole
    verification_status: VerificationStatus
    is_primary: bool
    decision_reason: str | None = None
    created_at: datetime


class UserOut(ORMModel):
    id: uuid.UUID
    full_name: str
    email: str | None = None
    phone_number: str | None = None
    avatar_url: str | None = None
    bio: str | None = None
    account_status: AccountStatus
    preferred_language: str
    reputation_score: int
    post_count: int
    must_change_password: bool
    created_at: datetime
    preferences: UserPreferenceOut | None = None
    memberships: list[MembershipSummaryOut] = []


class UserProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    bio: str | None = Field(default=None, max_length=300)
    avatar_url: str | None = None
    preferred_language: str | None = Field(default=None, pattern="^(en|am)$")


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserOut


class PasswordRecoveryResponse(BaseModel):
    message: str
    dev_otp_preview: str | None = None
