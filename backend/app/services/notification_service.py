import uuid
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models.enums import NotificationType, VerificationStatus
from app.models.governance import Notification
from app.models.neighborhood import CommunityMembership
from app.models.user import UserPreference


def _allows_notification(prefs: UserPreference | None, ntype: NotificationType, force_critical: bool = False) -> bool:
    if force_critical:
        return True
    if not prefs:
        return True
    mapping = {
        NotificationType.MESSAGE: prefs.notify_messages,
        NotificationType.POST_INTERACTION: prefs.notify_comments,
        NotificationType.EVENT: prefs.notify_events,
        NotificationType.MARKETPLACE: prefs.notify_marketplace,
        NotificationType.COORDINATION: prefs.notify_coordination,
        NotificationType.SAFETY_ALERT: prefs.notify_safety,
    }
    return mapping.get(ntype, True)


def create_notification(
    db: Session,
    *,
    user_id: uuid.UUID,
    notification_type: NotificationType,
    title: str,
    body: str,
    neighborhood_id: uuid.UUID | None = None,
    target_type: str | None = None,
    target_id: uuid.UUID | None = None,
    force_critical: bool = False,
) -> Notification | None:
    prefs = db.scalars(select(UserPreference).where(UserPreference.user_id == user_id)).first()
    if not _allows_notification(prefs, notification_type, force_critical=force_critical):
        return None
    notif = Notification(
        user_id=user_id,
        neighborhood_id=neighborhood_id,
        notification_type=notification_type,
        title=title[:180],
        body=body,
        target_type=target_type,
        target_id=target_id,
    )
    db.add(notif)
    return notif


def notify_neighborhood_residents(
    db: Session,
    *,
    neighborhood_id: uuid.UUID,
    exclude_user_id: uuid.UUID | None,
    notification_type: NotificationType,
    title: str,
    body: str,
    target_type: str | None = None,
    target_id: uuid.UUID | None = None,
    force_critical: bool = False,
) -> int:
    stmt = select(CommunityMembership.user_id).where(
        CommunityMembership.neighborhood_id == neighborhood_id,
        CommunityMembership.verification_status == VerificationStatus.APPROVED,
    )
    if exclude_user_id is not None:
        stmt = stmt.where(CommunityMembership.user_id != exclude_user_id)
    user_ids = list(db.scalars(stmt).all())
    count = 0
    for uid in user_ids:
        created = create_notification(
            db,
            user_id=uid,
            notification_type=notification_type,
            title=title,
            body=body,
            neighborhood_id=neighborhood_id,
            target_type=target_type,
            target_id=target_id,
            force_critical=force_critical,
        )
        if created is not None:
            count += 1
    return count
