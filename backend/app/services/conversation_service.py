"""Conversation service layer - business logic for team chat."""

from typing import Optional

from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.database import Conversation, ConversationParticipant, User
from app.schemas import ConversationCreate


def create_conversation(
    db: Session,
    conversation_data: ConversationCreate,
    created_by: int,
) -> Conversation:
    """Create a new direct or group conversation.

    For direct conversations (is_group=False), exactly 2 participants are expected
    (the creator plus one other). For group conversations, 2+ participants.
    """
    if not conversation_data.is_group and len(conversation_data.participant_ids) != 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Direct conversations require exactly one other participant",
        )

    conversation = Conversation(
        name=conversation_data.name,
        is_group=conversation_data.is_group,
        created_by=created_by,
    )
    db.add(conversation)
    db.flush()

    # Add creator as participant
    creator_participant = ConversationParticipant(
        conversation_id=conversation.id,
        user_id=created_by,
    )
    db.add(creator_participant)

    # Add other participants
    for user_id in conversation_data.participant_ids:
        if user_id == created_by:
            continue
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"User {user_id} not found",
            )
        participant = ConversationParticipant(
            conversation_id=conversation.id,
            user_id=user_id,
        )
        db.add(participant)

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
        .offset(skip)
        .limit(limit)
        .all()
    )


def get_direct_conversation(
    db: Session,
    user1_id: int,
    user2_id: int,
) -> Conversation | None:
    """Find an existing direct conversation between two users."""
    return (
        db.query(Conversation)
        .join(ConversationParticipant, Conversation.id == ConversationParticipant.conversation_id)
        .filter(Conversation.is_group == False)  # noqa: E712
        .filter(ConversationParticipant.user_id.in_([user1_id, user2_id]))
        .group_by(Conversation.id)
        .having(
            db.func.count(ConversationParticipant.user_id) == 2
        )
        .first()
    )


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