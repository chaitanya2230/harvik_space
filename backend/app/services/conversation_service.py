"""Conversation service layer - business logic for team chat."""

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import Conversation, ConversationParticipant, User
from app.schemas import ConversationCreate


def create_conversation(
    db: Session,
    conversation_data: ConversationCreate,
    created_by: int,
) -> Conversation:
    """Create a new direct or group conversation (deduplicates existing 1:1 chats)."""
    unique_other_ids = [uid for uid in dict.fromkeys(conversation_data.participant_ids) if uid != created_by]

    if not conversation_data.is_group:
        if len(conversation_data.participant_ids) != 1 or len(unique_other_ids) != 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Direct conversations require exactly one other participant",
            )
        existing = get_direct_conversation(db, created_by, unique_other_ids[0])
        if existing:
            return existing
    else:
        if len(unique_other_ids) < 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Group conversations require at least one other participant",
            )

    # Validate all target users exist and are active before mutating
    for user_id in unique_other_ids:
        user = db.query(User).filter(User.id == user_id, User.is_active == True).first()  # noqa: E712
        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"User {user_id} not found",
            )

    conversation = Conversation(
        name=conversation_data.name.strip() if conversation_data.name else None,
        is_group=conversation_data.is_group,
        created_by=created_by,
    )
    db.add(conversation)
    db.flush()

    db.add(ConversationParticipant(conversation_id=conversation.id, user_id=created_by))
    for user_id in unique_other_ids:
        db.add(ConversationParticipant(conversation_id=conversation.id, user_id=user_id))

    db.commit()
    db.refresh(conversation)
    return conversation


def get_conversation(db: Session, conversation_id: int) -> Conversation | None:
    """Get a conversation by ID."""
    return db.query(Conversation).filter(Conversation.id == conversation_id).first()


def list_conversations(
    db: Session,
    user_id: int,
    skip: int = 0,
    limit: int = 100,
) -> list[Conversation]:
    """List conversations a user is a participant of."""
    return (
        db.query(Conversation)
        .join(ConversationParticipant, Conversation.id == ConversationParticipant.conversation_id)
        .filter(ConversationParticipant.user_id == user_id)
        .order_by(Conversation.updated_at.desc(), Conversation.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


def enrich_conversations(
    db: Session,
    conversations: list[Conversation],
    current_user_id: int,
) -> list[dict]:
    """Attach unread_count for current_user_id and participant directory entries."""
    if not conversations:
        return []
    conv_ids = [c.id for c in conversations]
    rows = (
        db.query(ConversationParticipant, User)
        .join(User, ConversationParticipant.user_id == User.id)
        .filter(ConversationParticipant.conversation_id.in_(conv_ids))
        .all()
    )

    by_conv: dict[int, list[dict]] = {cid: [] for cid in conv_ids}
    unread_by_conv: dict[int, int] = {cid: 0 for cid in conv_ids}
    for cp, u in rows:
        by_conv[cp.conversation_id].append(
            {"id": u.id, "full_name": u.full_name, "email": u.email}
        )
        if cp.user_id == current_user_id:
            unread_by_conv[cp.conversation_id] = cp.unread_count

    return [
        {
            "id": c.id,
            "name": c.name,
            "is_group": c.is_group,
            "created_by": c.created_by,
            "unread_count": unread_by_conv.get(c.id, 0),
            "participants": by_conv.get(c.id, []),
            "created_at": c.created_at,
            "updated_at": c.updated_at,
        }
        for c in conversations
    ]


def get_direct_conversation(
    db: Session,
    user1_id: int,
    user2_id: int,
) -> Conversation | None:
    """Find an existing direct conversation between two distinct users."""
    if user1_id == user2_id:
        return None
    stmt = (
        select(ConversationParticipant.conversation_id)
        .join(Conversation, Conversation.id == ConversationParticipant.conversation_id)
        .filter(Conversation.is_group == False)  # noqa: E712
        .filter(ConversationParticipant.user_id.in_([user1_id, user2_id]))
        .group_by(ConversationParticipant.conversation_id)
        .having(func.count(func.distinct(ConversationParticipant.user_id)) == 2)
    )
    return db.query(Conversation).filter(Conversation.id.in_(stmt)).first()


def is_conversation_member(
    db: Session,
    conversation_id: int,
    user_id: int,
) -> bool:
    """Check if a user is a member of a conversation."""
    participant = (
        db.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == conversation_id,
            ConversationParticipant.user_id == user_id,
        )
        .first()
    )
    return participant is not None


def get_conversation_participants(
    db: Session,
    conversation_id: int,
) -> list[ConversationParticipant]:
    """Get all participants of a conversation."""
    return (
        db.query(ConversationParticipant)
        .filter(ConversationParticipant.conversation_id == conversation_id)
        .all()
    )


def get_conversation_participants_enriched(
    db: Session,
    conversation_id: int,
) -> list[dict]:
    """Get conversation participants joined with user info."""
    rows = (
        db.query(ConversationParticipant, User)
        .join(User, ConversationParticipant.user_id == User.id)
        .filter(ConversationParticipant.conversation_id == conversation_id)
        .all()
    )
    return [
        {
            "id": cp.id,
            "conversation_id": cp.conversation_id,
            "user_id": cp.user_id,
            "full_name": u.full_name,
            "email": u.email,
            "unread_count": cp.unread_count,
            "last_read_at": cp.last_read_at,
            "created_at": cp.created_at,
            "updated_at": cp.updated_at,
        }
        for cp, u in rows
    ]


def increment_unread_count(
    db: Session,
    conversation_id: int,
    user_id: int,
) -> None:
    """Increment the unread count for a user in a conversation."""
    participant = (
        db.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == conversation_id,
            ConversationParticipant.user_id == user_id,
        )
        .first()
    )
    if participant:
        participant.unread_count += 1
        db.commit()
