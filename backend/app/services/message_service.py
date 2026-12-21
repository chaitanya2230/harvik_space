"""Message service layer - business logic for chat messages."""

from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.database import Conversation, ConversationParticipant, Message, User
from app.schemas import MessageCreate


def create_message(
    db: Session,
    conversation_id: int,
    sender_id: int,
    message_data: MessageCreate,
) -> Message:
    """Create a new message in a conversation."""
    conversation = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conversation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found",
        )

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

    conversation.updated_at = datetime.now(timezone.utc)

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
    """List messages in a conversation ordered newest first."""
    return (
        db.query(Message)
        .filter(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.desc(), Message.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


def list_messages_enriched(
    db: Session,
    conversation_id: int,
    skip: int = 0,
    limit: int = 50,
) -> list[dict]:
    """List messages joined with sender_name without N+1 queries."""
    rows = (
        db.query(Message, User.full_name)
        .join(User, Message.sender_id == User.id)
        .filter(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.desc(), Message.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return [
        {
            "id": m.id,
            "conversation_id": m.conversation_id,
            "sender_id": m.sender_id,
            "sender_name": full_name,
            "content": "" if m.is_deleted else m.content,
            "message_type": m.message_type,
            "edited_at": m.edited_at,
            "is_deleted": m.is_deleted,
            "created_at": m.created_at,
            "updated_at": m.updated_at,
        }
        for m, full_name in rows
    ]


def edit_message(
    db: Session,
    message_id: int,
    sender_id: int,
    new_content: str,
) -> Message | None:
    """Edit a message (sender only)."""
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
    message.edited_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(message)
    return message


def delete_message(
    db: Session,
    message_id: int,
    sender_id: int,
) -> Message | None:
    """Soft-delete a message (sender only)."""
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
        participant.last_read_at = datetime.now(timezone.utc)
        db.commit()
