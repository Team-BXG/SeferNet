import uuid
from sqlalchemy import or_, select
from sqlalchemy.orm import Session
from app.models.coordination import CoordinationNotice
from app.models.enums import (
    ContentStatus,
    CoordinationStatus,
    EventStatus,
    LostFoundStatus,
    MarketplaceStatus,
    SafetyVerificationStatus,
)
from app.models.event import CommunityEvent
from app.models.lost_found import LostFoundReport
from app.models.marketplace import MarketplaceListing
from app.models.post import CommunityPost
from app.models.safety import SafetyReport


def unified_neighborhood_search(
    db: Session,
    *,
    neighborhood_id: uuid.UUID,
    query: str,
    scope: str = "all",
    limit_per_type: int = 10,
) -> dict:
    pattern = f"%{query.strip()}%"
    results: dict[str, list[dict]] = {
        "posts": [],
        "coordination": [],
        "safety": [],
        "lost_found": [],
        "marketplace": [],
        "events": [],
    }

    if scope in ("all", "posts"):
        posts = db.scalars(
            select(CommunityPost)
            .where(
                CommunityPost.neighborhood_id == neighborhood_id,
                CommunityPost.status == ContentStatus.ACTIVE,
                or_(CommunityPost.title.ilike(pattern), CommunityPost.body.ilike(pattern)),
            )
            .order_by(CommunityPost.created_at.desc())
            .limit(limit_per_type)
        ).all()
        results["posts"] = [
            {
                "id": str(p.id),
                "type": "POST",
                "category": p.category.value,
                "title": p.title,
                "snippet": p.body[:140],
                "is_official": p.is_official,
                "created_at": p.created_at.isoformat(),
            }
            for p in posts
        ]

    if scope in ("all", "coordination"):
        notices = db.scalars(
            select(CoordinationNotice)
            .where(
                CoordinationNotice.neighborhood_id == neighborhood_id,
                CoordinationNotice.status != CoordinationStatus.HIDDEN,
                or_(
                    CoordinationNotice.title.ilike(pattern),
                    CoordinationNotice.description.ilike(pattern),
                    CoordinationNotice.venue_area.ilike(pattern),
                ),
            )
            .order_by(CoordinationNotice.created_at.desc())
            .limit(limit_per_type)
        ).all()
        results["coordination"] = [
            {
                "id": str(n.id),
                "type": "COORDINATION",
                "category": n.category.value,
                "title": n.title,
                "snippet": f"{n.venue_area} • {n.description[:110]}",
                "status": n.status.value,
                "created_at": n.created_at.isoformat(),
            }
            for n in notices
        ]

    if scope in ("all", "safety"):
        alerts = db.scalars(
            select(SafetyReport)
            .where(
                SafetyReport.neighborhood_id == neighborhood_id,
                SafetyReport.verification_status != SafetyVerificationStatus.DISMISSED,
                or_(
                    SafetyReport.title.ilike(pattern),
                    SafetyReport.description.ilike(pattern),
                    SafetyReport.area_text.ilike(pattern),
                ),
            )
            .order_by(SafetyReport.created_at.desc())
            .limit(limit_per_type)
        ).all()
        results["safety"] = [
            {
                "id": str(s.id),
                "type": "SAFETY",
                "category": s.incident_type.value,
                "title": s.title,
                "snippet": f"{s.area_text} • {s.verification_status.value}",
                "severity": s.severity.value,
                "created_at": s.created_at.isoformat(),
            }
            for s in alerts
        ]

    if scope in ("all", "lost_found"):
        items = db.scalars(
            select(LostFoundReport)
            .where(
                LostFoundReport.neighborhood_id == neighborhood_id,
                LostFoundReport.lifecycle_status != LostFoundStatus.HIDDEN,
                or_(
                    LostFoundReport.title.ilike(pattern),
                    LostFoundReport.description.ilike(pattern),
                    LostFoundReport.area_text.ilike(pattern),
                ),
            )
            .order_by(LostFoundReport.created_at.desc())
            .limit(limit_per_type)
        ).all()
        results["lost_found"] = [
            {
                "id": str(lf.id),
                "type": "LOST_FOUND",
                "category": lf.report_type.value,
                "title": lf.title,
                "snippet": f"{lf.area_text} • {lf.lifecycle_status.value}",
                "created_at": lf.created_at.isoformat(),
            }
            for lf in items
        ]

    if scope in ("all", "marketplace"):
        listings = db.scalars(
            select(MarketplaceListing)
            .where(
                MarketplaceListing.neighborhood_id == neighborhood_id,
                MarketplaceListing.listing_status != MarketplaceStatus.REMOVED,
                or_(
                    MarketplaceListing.title.ilike(pattern),
                    MarketplaceListing.description.ilike(pattern),
                    MarketplaceListing.category.ilike(pattern),
                ),
            )
            .order_by(MarketplaceListing.created_at.desc())
            .limit(limit_per_type)
        ).all()
        results["marketplace"] = [
            {
                "id": str(m.id),
                "type": "MARKETPLACE",
                "category": m.category,
                "title": m.title,
                "snippet": f"{m.price_etb if m.price_etb is not None else 'Negotiable'} ETB • {m.pickup_area}",
                "status": m.listing_status.value,
                "created_at": m.created_at.isoformat(),
            }
            for m in listings
        ]

    if scope in ("all", "events"):
        events = db.scalars(
            select(CommunityEvent)
            .where(
                CommunityEvent.neighborhood_id == neighborhood_id,
                CommunityEvent.status != EventStatus.CANCELED,
                or_(
                    CommunityEvent.title.ilike(pattern),
                    CommunityEvent.description.ilike(pattern),
                    CommunityEvent.venue_name.ilike(pattern),
                ),
            )
            .order_by(CommunityEvent.start_at.asc())
            .limit(limit_per_type)
        ).all()
        results["events"] = [
            {
                "id": str(e.id),
                "type": "EVENT",
                "category": e.category.value,
                "title": e.title,
                "snippet": f"{e.venue_name} • {e.start_at.strftime('%Y-%m-%d %H:%M')}",
                "created_at": e.created_at.isoformat(),
            }
            for e in events
        ]

    return results
