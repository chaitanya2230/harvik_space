"""Meeting routes for video conferencing (Phase 3)."""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import get_current_active_user, get_db
from app.database import Meeting, MeetingParticipant, User
from app.schemas import (
    MeetingCreate,
    MeetingResponse,
    MeetingUpdate,
    LiveKitTokenRequest,
    LiveKitTokenResponse,
    MeetingParticipantResponse,
)
from app.services import meeting_service
from app.livekit import generate_livekit_token, build_room_name

router = APIRouter(prefix="/api/meetings", tags=["meetings"])


@router.post("", response_model=MeetingResponse, status_code=status.HTTP_201_CREATED)
def create_meeting(
    meeting_data: MeetingCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Create a new meeting. Authenticated users can create meetings."""
    meeting = meeting_service.create_meeting(db, meeting_data, current_user.id)
    return meeting


@router.get("", response_model=List[MeetingResponse])
def list_meetings(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    skip: int = 0,
    limit: int = 100,
):
    """List meetings created by the current user."""
    meetings = meeting_service.list_meetings(db, skip=skip, limit=limit, created_by=current_user.id)
    return meetings


@router.get("/{meeting_id}", response_model=MeetingResponse)
def get_meeting(
    meeting_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Get a meeting by ID. Only participants or the creator can view."""
    meeting = meeting_service.get_meeting(db, meeting_id)
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found",
        )
    # Check authorization: creator or participant
    if meeting.created_by != current_user.id:
        participant = (
            db.query(MeetingParticipant)
            .filter(MeetingParticipant.meeting_id == meeting_id, MeetingParticipant.user_id == current_user.id)
            .first()
        )
        if not participant:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view this meeting",
            )
    return meeting


@router.put("/{meeting_id}", response_model=MeetingResponse)
def update_meeting(
    meeting_id: int,
    meeting_data: MeetingUpdate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Update a meeting. Only the creator can update."""
    meeting = meeting_service.get_meeting(db, meeting_id)
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found",
        )
    if meeting.created_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the meeting creator can update this meeting",
        )
    updated = meeting_service.update_meeting(db, meeting_id, meeting_data)
    return updated


@router.post("/{meeting_id}/cancel", response_model=MeetingResponse)
def cancel_meeting(
    meeting_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Cancel a meeting. Only the creator can cancel."""
    meeting = meeting_service.get_meeting(db, meeting_id)
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found",
        )
    if meeting.created_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the meeting creator can cancel this meeting",
        )
    cancelled = meeting_service.cancel_meeting(db, meeting_id)
    return cancelled


@router.get("/{meeting_id}/participants", response_model=List[MeetingParticipantResponse])
def list_meeting_participants(
    meeting_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """List participants for a meeting. Only participants or creator can view."""
    meeting = meeting_service.get_meeting(db, meeting_id)
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found",
        )
    if meeting.created_by != current_user.id:
        participant = (
            db.query(MeetingParticipant)
            .filter(MeetingParticipant.meeting_id == meeting_id, MeetingParticipant.user_id == current_user.id)
            .first()
        )
        if not participant:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view meeting participants",
            )
    return meeting_service.get_meeting_participants(db, meeting_id)


@router.post("/{meeting_id}/participants", response_model=MeetingParticipantResponse)
def add_meeting_participant(
    meeting_id: int,
    user_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Add a participant to a meeting. Only the creator can add participants."""
    meeting = meeting_service.get_meeting(db, meeting_id)
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found",
        )
    if meeting.created_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the meeting creator can add participants",
        )
    # Verify the user exists
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    participant = meeting_service.add_participant(db, meeting_id, user_id)
    return participant


@router.post("/token", response_model=LiveKitTokenResponse)
def get_livekit_token(
    token_request: LiveKitTokenRequest,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Generate a LiveKit participant token for joining a meeting.

    The backend verifies the user is authorized to join the meeting
    before issuing a room-scoped, short-lived token.
    """
    meeting = meeting_service.get_meeting(db, token_request.meeting_id)
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found",
        )
    if meeting.status == "cancelled":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Meeting is cancelled",
        )

    # Check authorization: creator or participant
    is_authorized = meeting.created_by == current_user.id
    if not is_authorized:
        participant = (
            db.query(MeetingParticipant)
            .filter(
                MeetingParticipant.meeting_id == token_request.meeting_id,
                MeetingParticipant.user_id == current_user.id,
            )
            .first()
        )
        is_authorized = participant is not None

    if not is_authorized:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to join this meeting",
        )

    room_name = build_room_name(token_request.meeting_id)
    participant_identity = str(current_user.id)
    participant_name = token_request.participant_name or current_user.full_name

    token = generate_livekit_token(
        room_name=room_name,
        participant_identity=participant_identity,
        participant_name=participant_name,
        ttl_seconds=3600,  # 1 hour
    )

    return LiveKitTokenResponse(
        token=token,
        room_name=room_name,
        participant_identity=participant_identity,
    )