"""Message routes for team chat (Phase 4)."""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import get_current_active_user, get_db
from app.database import Conversation
from app.schemas import MessageCreate, MessageResponse
from app.services import message_service, conversation_service

router = APIRouter(prefix="/api/messages", tags=["messages"])


@router.post("", response_model=MessageResponse, status_code=status.HTTP_201_CREATED)
def create_message(
    message_data: MessageCreate,
    current_user = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Send a new message to a conversation."""
    message = message_service.create_message(
        db,
        conversation_id=message_data.conversation_id,
        sender_id=current_user.id,
        message_data=message_data,
    )
    return message


@router.get("/conversation/{conversation_id}", response_model=List[MessageResponse])
def list_messages(
    conversation_id: int,
    current_user = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    skip: int = 0,
    limit: int = 50,
):
    """List messages in a conversation. Only members can view."""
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
    messages = message_service.list_messages(db, conversation_id, skip=skip, limit=limit)
    return messages


@router.put("/{message_id}", response_model=MessageResponse)
def edit_message(
    message_id: int,
    content: str,
    current_user = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Edit a message. Only the sender can edit."""
    message = message_service.edit_message(db, message_id, current_user.id, content)
    if not message:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Message not found",
        )
    return message


@router.delete("/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_message(
    message_id: int,
    current_user = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Soft-delete a message. Only the sender can delete."""
    message = message_service.delete_message(db, message_id, current_user.id)
    if not message:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Message not found",
        )
    return None


@router.post("/conversation/{conversation_id}/read", status_code=status.HTTP_204_NO_CONTENT)
def mark_conversation_read(
    conversation_id: int,
    current_user = Depends(get_current_active_user),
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