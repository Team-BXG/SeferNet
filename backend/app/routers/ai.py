from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.permissions import AuthContext, get_verified_context
from app.schemas.ai import AIQueryRequest, AIQueryResponse
from app.services.ai_service import answer_neighborhood_query

router = APIRouter(prefix="/api/v1/ai", tags=["SeferNet AI Assistant"])


@router.post("/ask", response_model=AIQueryResponse)
async def ask_sefernet_ai(
    payload: AIQueryRequest,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    return await answer_neighborhood_query(
        db,
        neighborhood_id=ctx.neighborhood.id,
        neighborhood_name=f"{ctx.neighborhood.name}, {ctx.neighborhood.city}",
        query=payload.query,
    )
