from datetime import datetime, timezone
import uuid
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models.enums import LostFoundStatus, NotificationType
from app.models.lost_found import LostFoundReport
from app.services.notification_service import create_notification


def expire_stale_lost_found_reports(db: Session, neighborhood_id: uuid.UUID | None = None) -> int:
    """Automatically transition OPEN lost/found reports past expires_at to EXPIRED (BR-016)."""
    now = datetime.now(timezone.utc)
    stmt = select(LostFoundReport).where(
        LostFoundReport.lifecycle_status == LostFoundStatus.OPEN,
        LostFoundReport.expires_at <= now,
    )
    if neighborhood_id is not None:
        stmt = stmt.where(LostFoundReport.neighborhood_id == neighborhood_id)

    expired = list(db.scalars(stmt).all())
    for item in expired:
        item.lifecycle_status = LostFoundStatus.EXPIRED
        create_notification(
            db,
            user_id=item.reporter_id,
            neighborhood_id=item.neighborhood_id,
            notification_type=NotificationType.LOST_FOUND,
            title="Lost & Found Report Expired",
            body=f"Your report '{item.title}' expired after the retention period.",
            target_type="LOST_FOUND",
            target_id=item.id,
        )
    if expired:
        db.commit()
    return len(expired)
