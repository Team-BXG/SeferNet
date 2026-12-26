from datetime import datetime, timezone
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.permissions import (
    AuthContext,
    ensure_same_neighborhood,
    get_verified_context,
    require_active_posting_privilege,
)
from app.models.enums import ContentStatus, MembershipRole, NotificationType, PostCategory, ReactionType
from app.models.post import Comment, CommunityPost, Reaction
from app.models.user import User
from app.schemas.common import PaginatedResponse, StatusMessage
from app.schemas.post import (
    CommentCreate,
    CommentOut,
    PostCreate,
    PostOut,
    PostUpdate,
    ReactionToggleRequest,
    ReactionToggleResponse,
    TrendingTopicOut,
)
from app.services.audit_service import record_audit_log
from app.services.helpers import build_author_summary
from app.services.notification_service import create_notification, notify_neighborhood_residents

router = APIRouter(prefix="/api/v1/posts", tags=["Community Feed & Posts"])


def _serialize_post(db: Session, post: CommunityPost, current_user_id: uuid.UUID) -> PostOut:
    user_reacted = (
        db.scalars(
            select(Reaction).where(
                Reaction.post_id == post.id,
                Reaction.user_id == current_user_id,
            )
        ).first()
        is not None
    )
    return PostOut(
        id=post.id,
        neighborhood_id=post.neighborhood_id,
        author=build_author_summary(db, post.author_id, post.neighborhood_id),
        category=post.category,
        title=post.title,
        body=post.body,
        is_official=post.is_official,
        is_pinned=post.is_pinned,
        is_trending=post.is_trending,
        cultural_meta=post.cultural_meta,
        image_url=post.image_url,
        status=post.status,
        comment_count=post.comment_count,
        reaction_count=post.reaction_count,
        user_reacted=user_reacted,
        edited_at=post.edited_at,
        created_at=post.created_at,
    )


@router.get("", response_model=PaginatedResponse[PostOut])
def list_posts(
    sort: str = Query(default="recent", pattern="^(recent|hot)$"),
    category: PostCategory | None = Query(default=None),
    official_only: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    base = select(CommunityPost).where(
        CommunityPost.neighborhood_id == ctx.neighborhood.id,
        CommunityPost.status == ContentStatus.ACTIVE,
    )
    if category is not None:
        base = base.where(CommunityPost.category == category)
    if official_only:
        base = base.where(CommunityPost.is_official.is_(True))

    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    if sort == "hot":
        ordered = base.order_by(
            CommunityPost.is_pinned.desc(),
            desc(CommunityPost.reaction_count * 2 + CommunityPost.comment_count * 3),
            CommunityPost.created_at.desc(),
        )
    else:
        ordered = base.order_by(CommunityPost.is_pinned.desc(), CommunityPost.created_at.desc())

    rows = db.scalars(ordered.offset((page - 1) * page_size).limit(page_size)).all()
    items = [_serialize_post(db, p, ctx.user.id) for p in rows]
    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        has_next=(page * page_size) < total,
    )


@router.get("/trending", response_model=list[TrendingTopicOut])
def get_trending_topics(
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    rows = db.scalars(
        select(CommunityPost)
        .where(
            CommunityPost.neighborhood_id == ctx.neighborhood.id,
            CommunityPost.status == ContentStatus.ACTIVE,
        )
        .order_by(
            CommunityPost.is_trending.desc(),
            desc(CommunityPost.reaction_count + CommunityPost.comment_count),
            CommunityPost.created_at.desc(),
        )
        .limit(6)
    ).all()
    return [
        TrendingTopicOut(
            id=str(p.id),
            tag=p.category.value,
            title=p.title,
            post_id=p.id,
            category=p.category,
            engagement=p.reaction_count + p.comment_count,
        )
        for p in rows
    ]


@router.post("", response_model=PostOut, status_code=status.HTTP_201_CREATED)
def create_post(
    payload: PostCreate,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    assert ctx.membership is not None
    require_active_posting_privilege(ctx)

    if payload.is_official and ctx.membership.role not in (MembershipRole.NEIGHBORHOOD_ADMIN, MembershipRole.SYSTEM_ADMIN):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="BR-006: Only Neighborhood Administrators can publish official Kebele announcements.",
        )

    is_pinned = payload.is_pinned and ctx.membership.role in (
        MembershipRole.NEIGHBORHOOD_ADMIN,
        MembershipRole.SYSTEM_ADMIN,
    )
    post = CommunityPost(
        neighborhood_id=ctx.neighborhood.id,
        author_id=ctx.user.id,
        category=payload.category,
        title=payload.title.strip(),
        body=payload.body.strip(),
        is_official=payload.is_official,
        is_pinned=is_pinned,
        cultural_meta=payload.cultural_meta,
        image_url=payload.image_url,
    )
    db.add(post)
    ctx.user.post_count += 1
    db.flush()

    if post.is_official:
        record_audit_log(
            db,
            neighborhood_id=ctx.neighborhood.id,
            actor_id=ctx.user.id,
            action_type="OFFICIAL_ANNOUNCEMENT_PUBLISHED",
            target_type="POST",
            target_id=post.id,
            reason=f"Official Kebele announcement published: {post.title}",
        )
        notify_neighborhood_residents(
            db,
            neighborhood_id=ctx.neighborhood.id,
            exclude_user_id=ctx.user.id,
            notification_type=NotificationType.OFFICIAL_ANNOUNCEMENT,
            title=f"Official Notice: {post.title}",
            body=post.body[:160],
            target_type="POST",
            target_id=post.id,
        )

    db.commit()
    db.refresh(post)
    return _serialize_post(db, post, ctx.user.id)


@router.get("/{post_id}", response_model=PostOut)
def get_post(post_id: uuid.UUID, ctx: AuthContext = Depends(get_verified_context), db: Session = Depends(get_db)):
    post = db.get(CommunityPost, post_id)
    if not post or post.status == ContentStatus.DELETED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    ensure_same_neighborhood(post.neighborhood_id, ctx)
    if post.status == ContentStatus.HIDDEN and ctx.role not in (
        MembershipRole.MODERATOR,
        MembershipRole.NEIGHBORHOOD_ADMIN,
        MembershipRole.SYSTEM_ADMIN,
    ):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post unavailable.")
    return _serialize_post(db, post, ctx.user.id)


@router.patch("/{post_id}", response_model=PostOut)
def update_post(
    post_id: uuid.UUID,
    payload: PostUpdate,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    post = db.get(CommunityPost, post_id)
    if not post or post.status == ContentStatus.DELETED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    ensure_same_neighborhood(post.neighborhood_id, ctx)
    if post.author_id != ctx.user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only edit your own posts.")

    if payload.category is not None:
        post.category = payload.category
    if payload.title is not None:
        post.title = payload.title.strip()
    if payload.body is not None:
        post.body = payload.body.strip()
    if payload.image_url is not None:
        post.image_url = payload.image_url
    if payload.is_pinned is not None and ctx.role in (MembershipRole.NEIGHBORHOOD_ADMIN, MembershipRole.SYSTEM_ADMIN):
        post.is_pinned = payload.is_pinned
    post.edited_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(post)
    return _serialize_post(db, post, ctx.user.id)


@router.delete("/{post_id}", response_model=StatusMessage)
def delete_post(post_id: uuid.UUID, ctx: AuthContext = Depends(get_verified_context), db: Session = Depends(get_db)):
    post = db.get(CommunityPost, post_id)
    if not post or post.status == ContentStatus.DELETED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    ensure_same_neighborhood(post.neighborhood_id, ctx)
    if post.author_id != ctx.user.id and ctx.role not in (
        MembershipRole.MODERATOR,
        MembershipRole.NEIGHBORHOOD_ADMIN,
        MembershipRole.SYSTEM_ADMIN,
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied.")

    post.status = ContentStatus.DELETED
    author = db.get(User, post.author_id)
    if author and author.post_count > 0:
        author.post_count -= 1
    db.commit()
    return StatusMessage(message="Post deleted.")


@router.get("/{post_id}/comments", response_model=list[CommentOut])
def list_comments(post_id: uuid.UUID, ctx: AuthContext = Depends(get_verified_context), db: Session = Depends(get_db)):
    post = db.get(CommunityPost, post_id)
    if not post or post.status != ContentStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    ensure_same_neighborhood(post.neighborhood_id, ctx)
    rows = db.scalars(
        select(Comment)
        .where(Comment.post_id == post_id, Comment.status == ContentStatus.ACTIVE)
        .order_by(Comment.created_at.asc())
    ).all()
    return [
        CommentOut(
            id=c.id,
            post_id=c.post_id,
            author=build_author_summary(db, c.author_id, post.neighborhood_id),
            body=c.body,
            status=c.status,
            created_at=c.created_at,
        )
        for c in rows
    ]


@router.post("/{post_id}/comments", response_model=CommentOut, status_code=status.HTTP_201_CREATED)
def add_comment(
    post_id: uuid.UUID,
    payload: CommentCreate,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    require_active_posting_privilege(ctx)
    post = db.get(CommunityPost, post_id)
    if not post or post.status != ContentStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    ensure_same_neighborhood(post.neighborhood_id, ctx)

    comment = Comment(post_id=post.id, author_id=ctx.user.id, body=payload.body.strip())
    db.add(comment)
    post.comment_count += 1
    if post.author_id != ctx.user.id:
        create_notification(
            db,
            user_id=post.author_id,
            neighborhood_id=post.neighborhood_id,
            notification_type=NotificationType.POST_INTERACTION,
            title="New comment on your post",
            body=f"{ctx.user.full_name} commented on '{post.title}'.",
            target_type="POST",
            target_id=post.id,
        )
    db.commit()
    db.refresh(comment)
    return CommentOut(
        id=comment.id,
        post_id=comment.post_id,
        author=build_author_summary(db, comment.author_id, post.neighborhood_id),
        body=comment.body,
        status=comment.status,
        created_at=comment.created_at,
    )


@router.put("/{post_id}/reactions", response_model=ReactionToggleResponse)
def toggle_reaction(
    post_id: uuid.UUID,
    payload: ReactionToggleRequest,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    post = db.get(CommunityPost, post_id)
    if not post or post.status != ContentStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    ensure_same_neighborhood(post.neighborhood_id, ctx)

    existing = db.scalars(
        select(Reaction).where(
            Reaction.post_id == post_id,
            Reaction.user_id == ctx.user.id,
            Reaction.reaction_type == payload.reaction_type,
        )
    ).first()
    author = db.get(User, post.author_id)

    if existing:
        db.delete(existing)
        if post.reaction_count > 0:
            post.reaction_count -= 1
        if author and author.id != ctx.user.id and author.reputation_score >= 2:
            author.reputation_score -= 2
        reacted = False
    else:
        db.add(Reaction(post_id=post_id, user_id=ctx.user.id, reaction_type=payload.reaction_type))
        post.reaction_count += 1
        if author and author.id != ctx.user.id:
            author.reputation_score += 2
        reacted = True

    db.commit()
    db.refresh(post)
    return ReactionToggleResponse(
        post_id=post.id,
        reaction_type=payload.reaction_type,
        reacted=reacted,
        reaction_count=post.reaction_count,
    )
