from datetime import datetime, timezone
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.permissions import (
    AuthContext,
    ensure_same_neighborhood,
    get_verified_context,
    require_active_posting_privilege,
)
from app.models.enums import ChatCategory, ListingType, MarketplaceStatus, MembershipRole, NotificationType
from app.models.marketplace import MarketplaceListing
from app.models.messaging import Conversation, ConversationParticipant, Message
from app.models.user import UserBlock
from app.schemas.common import PaginatedResponse, StatusMessage
from app.schemas.marketplace import MarketplaceListingCreate, MarketplaceListingOut, MarketplaceListingUpdate
from app.schemas.messaging import ConversationOut
from app.services.helpers import build_author_summary, fuzz_coordinate
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/v1/marketplace", tags=["Marketplace & Local Services"])


def _serialize_listing(db: Session, item: MarketplaceListing) -> MarketplaceListingOut:
    return MarketplaceListingOut(
        id=item.id,
        neighborhood_id=item.neighborhood_id,
        seller=build_author_summary(db, item.seller_id, item.neighborhood_id),
        listing_type=item.listing_type,
        category=item.category,
        title=item.title,
        description=item.description,
        price_etb=item.price_etb,
        is_negotiable=item.is_negotiable,
        pickup_area=item.pickup_area,
        approx_lat=fuzz_coordinate(item.approx_lat),
        approx_lng=fuzz_coordinate(item.approx_lng),
        image_url=item.image_url,
        listing_status=item.listing_status,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


@router.get("", response_model=PaginatedResponse[MarketplaceListingOut])
def list_marketplace(
    listing_type: ListingType | None = Query(default=None),
    category: str | None = Query(default=None),
    status_filter: MarketplaceStatus | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None),
    sort: str = Query(default="recent", pattern="^(recent|price_asc|price_desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    stmt = select(MarketplaceListing).where(
        MarketplaceListing.neighborhood_id == ctx.neighborhood.id,
        MarketplaceListing.listing_status != MarketplaceStatus.REMOVED,
    )
    if listing_type is not None:
        stmt = stmt.where(MarketplaceListing.listing_type == listing_type)
    if category:
        stmt = stmt.where(MarketplaceListing.category.ilike(category.strip()))
    if status_filter is not None:
        stmt = stmt.where(MarketplaceListing.listing_status == status_filter)
    if q and q.strip():
        pat = f"%{q.strip()}%"
        stmt = stmt.where(or_(MarketplaceListing.title.ilike(pat), MarketplaceListing.description.ilike(pat)))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    if sort == "price_asc":
        ordered = stmt.order_by(MarketplaceListing.price_etb.asc().nullslast(), MarketplaceListing.created_at.desc())
    elif sort == "price_desc":
        ordered = stmt.order_by(MarketplaceListing.price_etb.desc().nullslast(), MarketplaceListing.created_at.desc())
    else:
        ordered = stmt.order_by(MarketplaceListing.created_at.desc())

    rows = db.scalars(ordered.offset((page - 1) * page_size).limit(page_size)).all()
    return PaginatedResponse(
        items=[_serialize_listing(db, r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
        has_next=(page * page_size) < total,
    )


@router.post("", response_model=MarketplaceListingOut, status_code=status.HTTP_201_CREATED)
def create_listing(
    payload: MarketplaceListingCreate,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    require_active_posting_privilege(ctx)
    item = MarketplaceListing(
        neighborhood_id=ctx.neighborhood.id,
        seller_id=ctx.user.id,
        listing_type=payload.listing_type,
        category=payload.category.strip(),
        title=payload.title.strip(),
        description=payload.description.strip(),
        price_etb=payload.price_etb,
        is_negotiable=payload.is_negotiable,
        pickup_area=payload.pickup_area.strip(),
        approx_lat=fuzz_coordinate(payload.approx_lat),
        approx_lng=fuzz_coordinate(payload.approx_lng),
        image_url=payload.image_url,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _serialize_listing(db, item)


@router.get("/{listing_id}", response_model=MarketplaceListingOut)
def get_listing(listing_id: uuid.UUID, ctx: AuthContext = Depends(get_verified_context), db: Session = Depends(get_db)):
    item = db.get(MarketplaceListing, listing_id)
    if not item or item.listing_status == MarketplaceStatus.REMOVED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Listing not found.")
    ensure_same_neighborhood(item.neighborhood_id, ctx)
    return _serialize_listing(db, item)


@router.patch("/{listing_id}", response_model=MarketplaceListingOut)
def update_listing(
    listing_id: uuid.UUID,
    payload: MarketplaceListingUpdate,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    item = db.get(MarketplaceListing, listing_id)
    if not item or item.listing_status == MarketplaceStatus.REMOVED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Listing not found.")
    ensure_same_neighborhood(item.neighborhood_id, ctx)
    if item.seller_id != ctx.user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the listing owner can edit this listing.")

    for field, val in payload.model_dump(exclude_none=True).items():
        setattr(item, field, val.strip() if isinstance(val, str) else val)
    db.commit()
    db.refresh(item)
    return _serialize_listing(db, item)


@router.delete("/{listing_id}", response_model=StatusMessage)
def remove_listing(listing_id: uuid.UUID, ctx: AuthContext = Depends(get_verified_context), db: Session = Depends(get_db)):
    item = db.get(MarketplaceListing, listing_id)
    if not item or item.listing_status == MarketplaceStatus.REMOVED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Listing not found.")
    ensure_same_neighborhood(item.neighborhood_id, ctx)
    if item.seller_id != ctx.user.id and ctx.role not in (
        MembershipRole.MODERATOR,
        MembershipRole.NEIGHBORHOOD_ADMIN,
        MembershipRole.SYSTEM_ADMIN,
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied.")

    item.listing_status = MarketplaceStatus.REMOVED
    db.commit()
    return StatusMessage(message="Listing removed.")


@router.post("/{listing_id}/inquire", response_model=ConversationOut, status_code=status.HTTP_201_CREATED)
def contact_seller(
    listing_id: uuid.UUID,
    initial_message: str | None = Query(default=None),
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    item = db.get(MarketplaceListing, listing_id)
    if not item or item.listing_status == MarketplaceStatus.REMOVED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Listing unavailable.")
    ensure_same_neighborhood(item.neighborhood_id, ctx)

    if item.seller_id == ctx.user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot message yourself about your own listing.")

    blocked = db.scalars(
        select(UserBlock).where(
            or_(
                (UserBlock.blocker_id == item.seller_id) & (UserBlock.blocked_id == ctx.user.id),
                (UserBlock.blocker_id == ctx.user.id) & (UserBlock.blocked_id == item.seller_id),
            )
        )
    ).first()
    if blocked:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Messaging unavailable due to block settings.")

    # Reuse existing contextual marketplace conversation if one exists between buyer & seller for this listing
    existing_convs = db.scalars(
        select(Conversation).where(
            Conversation.neighborhood_id == item.neighborhood_id,
            Conversation.category == ChatCategory.MARKETPLACE,
            Conversation.context_type == "MARKETPLACE",
            Conversation.context_id == item.id,
        )
    ).all()
    conv: Conversation | None = None
    for c in existing_convs:
        pids = {p.user_id for p in c.participants}
        if pids == {ctx.user.id, item.seller_id}:
            conv = c
            break

    if conv is None:
        conv = Conversation(
            neighborhood_id=item.neighborhood_id,
            category=ChatCategory.MARKETPLACE,
            title=item.title,
            context_type="MARKETPLACE",
            context_id=item.id,
            context_title=item.title,
            is_group=False,
        )
        db.add(conv)
        db.flush()
        db.add(ConversationParticipant(conversation_id=conv.id, user_id=ctx.user.id))
        db.add(ConversationParticipant(conversation_id=conv.id, user_id=item.seller_id))

    now = datetime.now(timezone.utc)
    msg_body = (initial_message or f"Hello, I am interested in your listing: {item.title}.").strip()
    msg = Message(conversation_id=conv.id, sender_id=ctx.user.id, body=msg_body, created_at=now)
    db.add(msg)
    conv.last_message_at = now
    create_notification(
        db,
        user_id=item.seller_id,
        neighborhood_id=item.neighborhood_id,
        notification_type=NotificationType.MARKETPLACE,
        title=f"Marketplace Inquiry: {item.title}",
        body=f"{ctx.user.full_name}: {msg_body[:120]}",
        target_type="CONVERSATION",
        target_id=conv.id,
    )
    db.commit()
    db.refresh(conv)

    return ConversationOut(
        id=conv.id,
        neighborhood_id=conv.neighborhood_id,
        category=conv.category,
        title=conv.title,
        context_type=conv.context_type,
        context_id=conv.context_id,
        context_title=conv.context_title,
        participant=build_author_summary(db, item.seller_id, conv.neighborhood_id),
        last_message=msg_body,
        last_message_at=conv.last_message_at,
        unread_count=0,
        is_blocked=False,
    )
