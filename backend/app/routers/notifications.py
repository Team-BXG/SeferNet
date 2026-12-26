from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.permissions import get_current_user
from app.models.governance import Notification
from app.models.user import User
from app.schemas.governance import NotificationMarkReadRequest, NotificationOut

router = APIRouter(prefix="/api/v1/notifications", tags=["Notifications"])


@router.get("")
def list_notifications(
    unread_only: bool = Query(default=False),
    limit: int = Query(default=40, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Notification).where(Notification.user_id == user.id)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))

    items = db.scalars(stmt.order_by(Notification.created_at.desc()).limit(limit)).all()
    unread_count = db.scalar(
        select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False))
    ) or 0
    return {
        "unread_count": unread_count,
        "items": [NotificationOut.model_validate(n) for n in items],
    }


@router.post("/read")
def mark_notifications_read(
    payload: NotificationMarkReadRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False))
    if not payload.mark_all and payload.notification_ids:
        stmt = stmt.where(Notification.id.in_(payload.notification_ids))
    elif not payload.mark_all and not payload.notification_ids:
        unread_count = db.scalar(
            select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False))
        ) or 0
        return {"unread_count": unread_count}

    for n in db.scalars(stmt).all():
        n.is_read = True
    db.commit()

    unread_count = db.scalar(
        select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False))
    ) or 0
    return {"unread_count": unread_count}
