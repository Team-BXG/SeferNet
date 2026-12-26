from datetime import datetime
import uuid
from pydantic import BaseModel, Field
from app.models.enums import ContentStatus, PostCategory, ReactionType
from app.schemas.common import AuthorSummary, ORMModel


class PostCreate(BaseModel):
    neighborhood_id: uuid.UUID | None = None
    category: PostCategory = PostCategory.GENERAL
    title: str = Field(min_length=3, max_length=180)
    body: str = Field(min_length=5, max_length=5000)
    is_official: bool = False
    is_pinned: bool = False
    image_url: str | None = None
    cultural_meta: dict | None = None


class PostUpdate(BaseModel):
    category: PostCategory | None = None
    title: str | None = Field(default=None, min_length=3, max_length=180)
    body: str | None = Field(default=None, min_length=5, max_length=5000)
    is_pinned: bool | None = None
    image_url: str | None = None


class CommentCreate(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


class CommentOut(ORMModel):
    id: uuid.UUID
    post_id: uuid.UUID
    author: AuthorSummary
    body: str
    status: ContentStatus
    created_at: datetime


class ReactionToggleRequest(BaseModel):
    reaction_type: ReactionType = ReactionType.HELPFUL


class ReactionToggleResponse(BaseModel):
    post_id: uuid.UUID
    reaction_type: ReactionType
    reacted: bool
    reaction_count: int


class PostOut(ORMModel):
    id: uuid.UUID
    neighborhood_id: uuid.UUID
    author: AuthorSummary
    category: PostCategory
    title: str
    body: str
    is_official: bool
    is_pinned: bool
    is_trending: bool
    cultural_meta: dict | None = None
    image_url: str | None = None
    status: ContentStatus
    comment_count: int
    reaction_count: int
    user_reacted: bool = False
    edited_at: datetime | None = None
    created_at: datetime


class TrendingTopicOut(BaseModel):
    id: str
    tag: str
    title: str
    post_id: uuid.UUID
    category: PostCategory
    engagement: int
