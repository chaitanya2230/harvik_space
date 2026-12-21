"""Conversation routes for team chat (Phase 4)."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.auth import get_current_active_user, get_db
from app.database import ConversationParticipant, User
from app.schemas import (
    ConversationCreate,
    ConversationParticipantResponse,
    ConversationResponse,
)
from app.services import conversation_service
from app.websocket import manager

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


@router.post("", response_model=ConversationResponse, status_code=status.HTTP_201_CREATED)
async def create_conversation(
    conversation_data: ConversationCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Create a new direct or group conversation (or return existing direct conversation)."""
    conversation = conversation_service.create_conversation(
        db, conversation_data, current_user.id
    )
    enriched = conversation_service.enrich_conversations(db, [conversation], current_user.id)[0]
    participant_ids = [
        p.user_id
        for p in db.query(ConversationParticipant.user_id)
        .join(User, ConversationParticipant.user_id == User.id)
        .filter(
            ConversationParticipant.conversation_id == conversation.id,
            User.is_active == True,  # noqa: E712
        )
        .all()
    ]
    event_payload = {
        "event": "conversation_created",
        "conversation_id": conversation.id,
    }
    await manager.broadcast_to_users(participant_ids, event_payload)
    manager.publish_cross_worker(
        {
            "kind": "users",
            "user_ids": participant_ids,
            "payload": event_payload,
        }
    )
    return enriched


@router.get("", response_model=List[ConversationResponse])
def list_conversations(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
):
    """List conversations the current user participates in."""
    conversations = conversation_service.list_conversations(
        db, current_user.id, skip=skip, limit=limit
    )
    return conversation_service.enrich_conversations(db, conversations, current_user.id)


@router.get("/{conversation_id}", response_model=ConversationResponse)
def get_conversation(
    conversation_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Get a conversation by ID (members only)."""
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
    return conversation_service.enrich_conversations(db, [conversation], current_user.id)[0]


@router.get("/{conversation_id}/participants", response_model=List[ConversationParticipantResponse])
def list_conversation_participants(
    conversation_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """List participants of a conversation (members only)."""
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
    return conversation_service.get_conversation_participants_enriched(db, conversation_id)
