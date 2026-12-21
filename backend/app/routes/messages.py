"""Message routes for team chat (Phase 4)."""

from typing import List, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.auth import get_current_active_user, get_db
from app.database import ConversationParticipant, User
from app.schemas import MessageCreate, MessageResponse, MessageUpdate
from app.services import conversation_service, message_service, notification_service
from app.websocket import manager

router = APIRouter(prefix="/api/messages", tags=["messages"])


async def _broadcast_chat_event(
    db: Session,
    conversation_id: int,
    event_name: str,
    payload_message: dict,
) -> None:
    """Broadcast a chat event to all members of a conversation across WS and Redis."""
    participant_ids = [
        p.user_id
        for p in db.query(ConversationParticipant.user_id)
        .join(User, ConversationParticipant.user_id == User.id)
        .filter(
            ConversationParticipant.conversation_id == conversation_id,
            User.is_active == True,  # noqa: E712
        )
        .all()
    ]
    event_payload = {
        "event": event_name,
        "conversation_id": conversation_id,
        "message": payload_message,
    }
    await manager.broadcast_to_users(participant_ids, event_payload)
    manager.publish_cross_worker(
        {
            "kind": "users",
            "user_ids": participant_ids,
            "payload": event_payload,
        }
    )


def _serialize_message(msg, sender_name: str | None) -> dict:
    return {
        "id": msg.id,
        "conversation_id": msg.conversation_id,
        "sender_id": msg.sender_id,
        "sender_name": sender_name,
        "content": "" if msg.is_deleted else msg.content,
        "message_type": msg.message_type,
        "edited_at": msg.edited_at.isoformat() if msg.edited_at else None,
        "is_deleted": msg.is_deleted,
        "created_at": msg.created_at.isoformat() if msg.created_at else None,
        "updated_at": msg.updated_at.isoformat() if msg.updated_at else None,
    }


@router.post("", response_model=MessageResponse, status_code=status.HTTP_201_CREATED)
async def create_message(
    message_data: MessageCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Send a new message to a conversation and broadcast via WebSocket."""
    message = message_service.create_message(
        db,
        conversation_id=message_data.conversation_id,
        sender_id=current_user.id,
        message_data=message_data,
    )

    serialized = _serialize_message(message, current_user.full_name)
    await _broadcast_chat_event(db, message.conversation_id, "message_created", serialized)

    participants = (
        db.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == message_data.conversation_id,
            ConversationParticipant.user_id != current_user.id,
        )
        .all()
    )
    for participant in participants:
        notification_service.create_notification(
            db,
            user_id=participant.user_id,
            type="message",
            title=f"New message from {current_user.full_name}",
            content=message_data.content[:100] + ("..." if len(message_data.content) > 100 else ""),
            related_entity_type="conversation",
            related_entity_id=message_data.conversation_id,
        )

    return serialized


@router.get("/conversation/{conversation_id}", response_model=List[MessageResponse])
def list_messages(
    conversation_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
):
    """List messages in a conversation (members only)."""
    conversation = conversation_service.get_conversation(db, conversation_id)
    if not conversation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found",
        )
    if not conversation_service.is_conversation_member(db, conversation_id, current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not a member of this conversation",
        )
    return message_service.list_messages_enriched(db, conversation_id, skip=skip, limit=limit)


@router.put("/{message_id}", response_model=MessageResponse)
async def edit_message(
    message_id: int,
    content: Optional[str] = None,
    payload: Optional[MessageUpdate] = Body(default=None),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Edit a message (sender only)."""
    new_content = payload.content if payload is not None else content
    if not new_content or not new_content.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Message content cannot be empty",
        )
    message = message_service.edit_message(db, message_id, current_user.id, new_content.strip())
    if not message:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Message not found",
        )
    serialized = _serialize_message(message, current_user.full_name)
    await _broadcast_chat_event(db, message.conversation_id, "message_edited", serialized)
    return serialized


@router.delete("/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_message(
    message_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Soft-delete a message (sender only)."""
    message = message_service.delete_message(db, message_id, current_user.id)
    if not message:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Message not found",
        )
    serialized = _serialize_message(message, current_user.full_name)
    await _broadcast_chat_event(db, message.conversation_id, "message_deleted", serialized)
    return None


@router.post("/conversation/{conversation_id}/read", status_code=status.HTTP_204_NO_CONTENT)
def mark_conversation_read(
    conversation_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Mark all messages in a conversation as read for the current user."""
    conversation = conversation_service.get_conversation(db, conversation_id)
    if not conversation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found",
        )
    if not conversation_service.is_conversation_member(db, conversation_id, current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not a member of this conversation",
        )
    message_service.mark_as_read(db, conversation_id, current_user.id)
    return None
