from datetime import datetime, timezone
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session
from app.core.database import SessionLocal, get_db
from app.core.permissions import AuthContext, ensure_same_neighborhood, get_verified_context
from app.core.security import JWTError, decode_token
from app.models.enums import ChatCategory, NotificationType, VerificationStatus
from app.models.messaging import Conversation, ConversationParticipant, Message
from app.models.neighborhood import CommunityMembership
from app.models.user import User, UserBlock
from app.schemas.messaging import ConversationCreate, ConversationOut, MessageCreate, MessageOut
from app.services.helpers import build_author_summary
from app.services.notification_service import create_notification
from app.services.ws_manager import ws_manager

router = APIRouter(tags=["Messaging & WebSockets"])


def _check_block_between(db: Session, user_a: uuid.UUID, user_b: uuid.UUID) -> bool:
    return (
        db.scalars(
            select(UserBlock).where(
                or_(
                    (UserBlock.blocker_id == user_a) & (UserBlock.blocked_id == user_b),
                    (UserBlock.blocker_id == user_b) & (UserBlock.blocked_id == user_a),
                )
            )
        ).first()
        is not None
    )


def _serialize_conversation(db: Session, conv: Conversation, current_user_id: uuid.UUID) -> ConversationOut:
    me_part = next((p for p in conv.participants if p.user_id == current_user_id), None)
    other_part = next((p for p in conv.participants if p.user_id != current_user_id), None)
    other_id = other_part.user_id if other_part else current_user_id

    last_msg = db.scalars(
        select(Message).where(Message.conversation_id == conv.id).order_by(Message.created_at.desc()).limit(1)
    ).first()

    unread_stmt = select(Message).where(
        Message.conversation_id == conv.id,
        Message.sender_id != current_user_id,
    )
    if me_part and me_part.last_read_at:
        unread_stmt = unread_stmt.where(Message.created_at > me_part.last_read_at)
    unread_count = len(db.scalars(unread_stmt).all())

    return ConversationOut(
        id=conv.id,
        neighborhood_id=conv.neighborhood_id,
        category=conv.category,
        title=conv.title,
        context_type=conv.context_type,
        context_id=conv.context_id,
        context_title=conv.context_title,
        participant=build_author_summary(db, other_id, conv.neighborhood_id),
        last_message=last_msg.body if last_msg else None,
        last_message_at=conv.last_message_at,
        unread_count=unread_count,
        is_blocked=_check_block_between(db, current_user_id, other_id) if other_id != current_user_id else False,
    )


@router.get("/api/v1/chats", response_model=list[ConversationOut])
def list_conversations(
    category: ChatCategory | None = Query(default=None),
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    stmt = (
        select(Conversation)
        .join(ConversationParticipant, ConversationParticipant.conversation_id == Conversation.id)
        .where(
            Conversation.neighborhood_id == ctx.neighborhood.id,
            ConversationParticipant.user_id == ctx.user.id,
        )
        .order_by(Conversation.last_message_at.desc())
    )
    if category is not None:
        stmt = stmt.where(Conversation.category == category)

    convs = db.scalars(stmt).all()
    return [_serialize_conversation(db, c, ctx.user.id) for c in convs]


@router.post("/api/v1/chats", response_model=ConversationOut, status_code=status.HTTP_201_CREATED)
def create_or_open_conversation(
    payload: ConversationCreate,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    assert ctx.neighborhood is not None
    if payload.recipient_id == ctx.user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot start a conversation with yourself.")

    recipient_membership = db.scalars(
        select(CommunityMembership).where(
            CommunityMembership.user_id == payload.recipient_id,
            CommunityMembership.neighborhood_id == ctx.neighborhood.id,
            CommunityMembership.verification_status == VerificationStatus.APPROVED,
        )
    ).first()
    if not recipient_membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Recipient must be a verified resident of the same neighborhood.",
        )

    if _check_block_between(db, ctx.user.id, payload.recipient_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Messaging blocked between these users.")

    existing = db.scalars(
        select(Conversation)
        .join(ConversationParticipant, ConversationParticipant.conversation_id == Conversation.id)
        .where(
            Conversation.neighborhood_id == ctx.neighborhood.id,
            Conversation.category == payload.category,
            Conversation.context_id == payload.context_id,
            ConversationParticipant.user_id == ctx.user.id,
        )
    ).all()
    conv = None
    for c in existing:
        if {p.user_id for p in c.participants} == {ctx.user.id, payload.recipient_id}:
            conv = c
            break

    if conv is None:
        conv = Conversation(
            neighborhood_id=ctx.neighborhood.id,
            category=payload.category,
            title=payload.context_title,
            context_type=payload.context_type,
            context_id=payload.context_id,
            context_title=payload.context_title,
            is_group=False,
        )
        db.add(conv)
        db.flush()
        db.add(ConversationParticipant(conversation_id=conv.id, user_id=ctx.user.id, last_read_at=datetime.now(timezone.utc)))
        db.add(ConversationParticipant(conversation_id=conv.id, user_id=payload.recipient_id))

    if payload.initial_message:
        now = datetime.now(timezone.utc)
        msg = Message(conversation_id=conv.id, sender_id=ctx.user.id, body=payload.initial_message.strip(), created_at=now)
        db.add(msg)
        conv.last_message_at = now
        create_notification(
            db,
            user_id=payload.recipient_id,
            neighborhood_id=ctx.neighborhood.id,
            notification_type=NotificationType.MESSAGE,
            title=f"New message from {ctx.user.full_name}",
            body=msg.body[:120],
            target_type="CONVERSATION",
            target_id=conv.id,
        )

    db.commit()
    db.refresh(conv)
    return _serialize_conversation(db, conv, ctx.user.id)


@router.get("/api/v1/chats/{conversation_id}/messages", response_model=list[MessageOut])
def get_messages(
    conversation_id: uuid.UUID,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    conv = db.get(Conversation, conversation_id)
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    ensure_same_neighborhood(conv.neighborhood_id, ctx)

    me_part = db.scalars(
        select(ConversationParticipant).where(
            ConversationParticipant.conversation_id == conv.id,
            ConversationParticipant.user_id == ctx.user.id,
        )
    ).first()
    if not me_part:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not a participant in this conversation.")

    me_part.last_read_at = datetime.now(timezone.utc)
    db.commit()

    rows = db.scalars(
        select(Message).where(Message.conversation_id == conv.id).order_by(Message.created_at.asc())
    ).all()
    out = []
    for m in rows:
        sender = db.get(User, m.sender_id)
        out.append(
            MessageOut(
                id=m.id,
                conversation_id=m.conversation_id,
                sender_id=m.sender_id,
                sender_name=sender.full_name if sender else "Neighbor",
                body=m.body,
                attachment_url=m.attachment_url,
                created_at=m.created_at,
            )
        )
    return out


@router.post("/api/v1/chats/{conversation_id}/messages", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
async def send_message(
    conversation_id: uuid.UUID,
    payload: MessageCreate,
    ctx: AuthContext = Depends(get_verified_context),
    db: Session = Depends(get_db),
):
    conv = db.get(Conversation, conversation_id)
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    ensure_same_neighborhood(conv.neighborhood_id, ctx)

    participants = db.scalars(
        select(ConversationParticipant).where(ConversationParticipant.conversation_id == conv.id)
    ).all()
    me_part = next((p for p in participants if p.user_id == ctx.user.id), None)
    if not me_part:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not a participant in this conversation.")

    other_parts = [p for p in participants if p.user_id != ctx.user.id]
    for other in other_parts:
        if _check_block_between(db, ctx.user.id, other.user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="BR-019: Message rejected because a participant has blocked the other user.",
            )

    msg = Message(
        conversation_id=conv.id,
        sender_id=ctx.user.id,
        body=payload.body.strip(),
        attachment_url=payload.attachment_url,
    )
    db.add(msg)
    now = datetime.now(timezone.utc)
    conv.last_message_at = now
    me_part.last_read_at = now

    for other in other_parts:
        create_notification(
            db,
            user_id=other.user_id,
            neighborhood_id=conv.neighborhood_id,
            notification_type=NotificationType.MESSAGE,
            title=f"Message from {ctx.user.full_name}",
            body=msg.body[:120],
            target_type="CONVERSATION",
            target_id=conv.id,
        )

    db.commit()
    db.refresh(msg)

    msg_out = MessageOut(
        id=msg.id,
        conversation_id=msg.conversation_id,
        sender_id=msg.sender_id,
        sender_name=ctx.user.full_name,
        body=msg.body,
        attachment_url=msg.attachment_url,
        created_at=msg.created_at,
    )
    for other in other_parts:
        await ws_manager.send_to_user(other.user_id, "new_message", msg_out.model_dump(mode="json"))
    return msg_out


@router.websocket("/ws/v1/stream")
async def websocket_stream(websocket: WebSocket, token: str = Query(...)):
    try:
        payload = decode_token(token)
        if payload.get("type") != "access" or not payload.get("sub"):
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return
        user_id = uuid.UUID(payload["sub"])
    except (JWTError, ValueError):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    with SessionLocal() as db:
        user = db.get(User, user_id)
        if not user:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

    await ws_manager.connect(user_id, websocket)
    try:
        while True:
            text = await websocket.receive_text()
            if text == "ping":
                await websocket.send_json({"event": "pong"})
    except WebSocketDisconnect:
        ws_manager.disconnect(user_id, websocket)
