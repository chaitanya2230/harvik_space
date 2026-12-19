"""Message service layer - business logic for chat messages."""

from typing import Optional

from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.database import Message, Conversation, ConversationParticipant, User
from app.schemas import MessageCreate


def create_message(
    db: Session,
    conversation_id: int,
    sender_id: int,
    message_data: MessageCreate,
) -> Message:
    """Create a new message in a conversation."""
    # Verify conversation exists
    conversation = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conversation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found",
        )

    # Verify sender is a member of the conversation
    is_member = (
        db.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == conversation_id,
            ConversationParticipant.user_id == sender_id,
        )
        .first()
    )
    if not is_member:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not a member of this conversation",
        )

    message = Message(
        conversation_id=conversation_id,
        sender_id=sender_id,
        content=message_data.content,
        message_type=message_data.message_type,
    )
    db.add(message)
    db.flush()

    # Increment unread count for all other participants
    participants = (
        db.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == conversation_id,
            ConversationParticipant.user_id != sender_id,
        )
        .all()
    )
    for participant in participants:
        participant.unread_count += 1

    db.commit()
    db.refresh(message)
    return message


def get_message(db: Session, message_id: int) -> Message | None:
    """Get a message by ID."""
    return db.query(Message).filter(Message.id == message_id).first()


def list_messages(
    db: Session,
    conversation_id: int,
    skip: int = 0,
    limit: int = 50,
) -> list[Message]:
    """List messages in a conversation, ordered by creation time (newest first)."""
    return (
        db.query(Message)
        .filter(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


def edit_message(
    db: Session,
    message_id: int,
    sender_id: int,
    new_content: str,
) -> Message | None:
    """Edit a message. Only the sender can edit their own message."""
    message = get_message(db, message_id)
    if not message:
        return None
    if message.sender_id != sender_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the message sender can edit this message",
        )
    if message.is_deleted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot edit a deleted message",
        )
    message.content = new_content
    from datetime import datetime, timezone
    message.edited_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(message)
    return message


def delete_message(
    db: Session,
    message_id: int,
    sender_id: int,
) -> Message | None:
    """Soft-delete a message. Only the sender can delete their own message."""
    message = get_message(db, message_id)
    if not message:
        return None
    if message.sender_id != sender_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the message sender can delete this message",
        )
    message.is_deleted = True
    db.commit()
    db.refresh(message)
    return message


def mark_as_read(
    db: Session,
    conversation_id: int,
    user_id: int,
) -> None:
    """Mark all messages in a conversation as read for a user."""
    participant = (
        db.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == conversation_id,
            ConversationParticipant.user_id == user_id,
        )
        .first()
    )
    if participant:
        participant.unread_count = 0
        from datetime import datetime, timezone
        participant.last_read_at = datetime.now(timezone.utc)
        db.commit()