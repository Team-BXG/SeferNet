import uuid
from sqlalchemy.orm import Session
from app.models.governance import AuditLog


def record_audit_log(
    db: Session,
    *,
    actor_id: uuid.UUID,
    action_type: str,
    target_type: str,
    target_id: uuid.UUID,
    reason: str,
    neighborhood_id: uuid.UUID | None = None,
    extra_data: dict | None = None,
) -> AuditLog:
    entry = AuditLog(
        neighborhood_id=neighborhood_id,
        actor_id=actor_id,
        action_type=action_type,
        target_type=target_type,
        target_id=target_id,
        reason=reason,
        extra_data=extra_data or {},
    )
    db.add(entry)
    return entry
