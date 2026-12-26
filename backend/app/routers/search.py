from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.permissions import AuthContext, get_verified_context
from app.services.search_service import unified_neighborhood_search

router = APIRouter(prefix="/api/v1/search", tags=["Unified Search"])


@router.get("")
def search_neighborhood(
    q: str = Query(min_length=2, max_length=120),
    scope: str = Query(default="all", pattern="^(all|posts|coordination|safety|lost_found|marketplace|events)$"),
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    return unified_neighborhood_search(db, neighborhood_id=ctx.neighborhood.id, query=q, scope=scope)
