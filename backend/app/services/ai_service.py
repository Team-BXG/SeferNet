import re
import uuid
import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.models.coordination import CoordinationNotice
from app.models.enums import ContentStatus, CoordinationStatus, EventStatus, SafetyVerificationStatus
from app.models.event import CommunityEvent
from app.models.post import CommunityPost
from app.models.safety import SafetyReport
from app.schemas.ai import AICitationOut, AIQueryResponse

STOPWORDS = {
    "is", "there", "the", "a", "an", "in", "on", "for", "of", "to", "are", "any",
    "today", "what", "when", "where", "who", "how", "have", "been", "about", "me",
}


def _extract_keywords(query: str) -> list[str]:
    tokens = re.findall(r"[A-Za-z0-9\u1200-\u137F]+", query.lower())
    filtered = [t for t in tokens if len(t) >= 2 and t not in STOPWORDS]
    return filtered or tokens[:4]


def _score_text(text: str, keywords: list[str]) -> int:
    lower = text.lower()
    return sum(1 for kw in keywords if kw in lower)


async def answer_neighborhood_query(
    db: Session,
    *,
    neighborhood_id: uuid.UUID,
    neighborhood_name: str,
    query: str,
) -> AIQueryResponse:
    """Strictly grounded retrieval over authorized neighborhood records (BR-021 / BR-022 / BR-024)."""
    keywords = _extract_keywords(query)
    candidates: list[tuple[int, AICitationOut]] = []

    posts = db.scalars(
        select(CommunityPost)
        .where(
            CommunityPost.neighborhood_id == neighborhood_id,
            CommunityPost.status == ContentStatus.ACTIVE,
        )
        .order_by(CommunityPost.created_at.desc())
        .limit(40)
    ).all()
    for p in posts:
        score = _score_text(f"{p.title} {p.body} {p.category.value}", keywords)
        if p.is_official:
            score += 1 if score > 0 else 0
        if score > 0:
            candidates.append((
                score,
                AICitationOut(
                    source_type="OFFICIAL_POST" if p.is_official else "POST",
                    source_id=p.id,
                    title=p.title,
                    snippet=p.body[:180],
                    created_at=p.created_at.strftime("%Y-%m-%d %H:%M UTC"),
                ),
            ))

    alerts = db.scalars(
        select(SafetyReport)
        .where(
            SafetyReport.neighborhood_id == neighborhood_id,
            SafetyReport.verification_status != SafetyVerificationStatus.DISMISSED,
        )
        .order_by(SafetyReport.created_at.desc())
        .limit(20)
    ).all()
    for s in alerts:
        score = _score_text(f"{s.title} {s.description} {s.area_text} safety alert", keywords)
        if score > 0:
            candidates.append((
                score,
                AICitationOut(
                    source_type=f"SAFETY_{s.verification_status.value}",
                    source_id=s.id,
                    title=s.title,
                    snippet=f"{s.area_text} ({s.verification_status.value}): {s.description[:150]}",
                    created_at=s.created_at.strftime("%Y-%m-%d %H:%M UTC"),
                ),
            ))

    notices = db.scalars(
        select(CoordinationNotice)
        .where(
            CoordinationNotice.neighborhood_id == neighborhood_id,
            CoordinationNotice.status != CoordinationStatus.HIDDEN,
        )
        .order_by(CoordinationNotice.created_at.desc())
        .limit(20)
    ).all()
    for n in notices:
        score = _score_text(f"{n.title} {n.description} {n.category.value} {n.venue_area} volunteer edir ekub", keywords)
        if score > 0:
            candidates.append((
                score,
                AICitationOut(
                    source_type=f"COORDINATION_{n.category.value}",
                    source_id=n.id,
                    title=n.title,
                    snippet=f"{n.venue_area}: {n.description[:150]}",
                    created_at=n.created_at.strftime("%Y-%m-%d %H:%M UTC"),
                ),
            ))

    events = db.scalars(
        select(CommunityEvent)
        .where(
            CommunityEvent.neighborhood_id == neighborhood_id,
            CommunityEvent.status == EventStatus.SCHEDULED,
        )
        .order_by(CommunityEvent.start_at.asc())
        .limit(15)
    ).all()
    for e in events:
        score = _score_text(f"{e.title} {e.description} {e.venue_name} event activity", keywords)
        if score > 0:
            candidates.append((
                score,
                AICitationOut(
                    source_type="EVENT",
                    source_id=e.id,
                    title=e.title,
                    snippet=f"At {e.venue_name} on {e.start_at.strftime('%Y-%m-%d %H:%M UTC')}",
                    created_at=e.created_at.strftime("%Y-%m-%d %H:%M UTC"),
                ),
            ))

    candidates.sort(key=lambda item: item[0], reverse=True)
    top_citations = [c[1] for c in candidates[:4]]

    if not top_citations:
        return AIQueryResponse(
            available=True,
            answer=(
                f"I could not find any matching neighborhood records in {neighborhood_name} for \"{query}\". "
                "Try posting a question to neighbors or checking the Feed and Coordination tabs."
            ),
            citations=[],
            notice="Grounded retrieval only — no unverified facts generated.",
        )

    settings = get_settings()
    if settings.OPENAI_API_KEY:
        context_lines = "\n".join(
            f"- [{c.source_type}] {c.title} ({c.created_at}): {c.snippet}" for c in top_citations
        )
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                    json={
                        "model": settings.AI_MODEL,
                        "temperature": 0.1,
                        "messages": [
                            {
                                "role": "system",
                                "content": (
                                    f"You are SeferNet AI for {neighborhood_name}. Answer ONLY using the provided "
                                    "neighborhood records, cite titles, and never invent facts."
                                ),
                            },
                            {"role": "user", "content": f"Question: {query}\n\nRecords:\n{context_lines}"},
                        ],
                    },
                )
                if resp.status_code == 200:
                    text = resp.json()["choices"][0]["message"]["content"].strip()
                    return AIQueryResponse(available=True, answer=text, citations=top_citations)
        except Exception:
            pass

    summary_parts = [f"Based on recent {neighborhood_name} records:"]
    for idx, cit in enumerate(top_citations, start=1):
        summary_parts.append(f"{idx}. [{cit.source_type}] {cit.title} ({cit.created_at}) — {cit.snippet}")

    return AIQueryResponse(
        available=True,
        answer="\n".join(summary_parts),
        citations=top_citations,
        notice="Local grounded retrieval active (no external LLM key required).",
    )
