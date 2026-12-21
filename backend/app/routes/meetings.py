"""Meeting routes for video conferencing (Phase 3)."""

from typing import List, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.auth import get_current_active_user, get_db
from app.config import settings
from app.database import MeetingParticipant, User
from app.livekit import (
    build_room_name,
    delete_livekit_room,
    generate_livekit_token,
    mute_livekit_participant_audio,
    remove_livekit_participant,
)
from app.redis_client import check_rate_limit
from app.schemas import (
    LiveKitTokenRequest,
    LiveKitTokenResponse,
    MeetingCreate,
    MeetingParticipantAdd,
    MeetingParticipantResponse,
    MeetingResponse,
    MeetingUpdate,
    MuteParticipantRequest,
    SimpleMessageResponse,
)
from app.services import audit_service, meeting_service, notification_service

router = APIRouter(prefix="/api/meetings", tags=["meetings"])


@router.post("", response_model=MeetingResponse, status_code=status.HTTP_201_CREATED)
def create_meeting(
    meeting_data: MeetingCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Create a new meeting. Authenticated users can create meetings."""
    meeting = meeting_service.create_meeting(db, meeting_data, current_user.id)

    participants = meeting_service.get_meeting_participants(db, meeting.id)
    for participant in participants:
        if participant.user_id != current_user.id:
            notification_service.create_notification(
                db,
                user_id=participant.user_id,
                type="meeting_invitation",
                title="New Meeting Invitation",
                content=f"{current_user.full_name} has invited you to a meeting: {meeting.title}",
                related_entity_type="meeting",
                related_entity_id=meeting.id,
            )

    return meeting


@router.get("", response_model=List[MeetingResponse])
def list_meetings(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    status_filter: str | None = None,
):
    """List meetings the current user created or participates in."""
    return meeting_service.list_meetings(
        db, skip=skip, limit=limit, user_id=current_user.id, status=status_filter
    )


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

    participants = meeting_service.get_meeting_participants(db, meeting.id)
    for participant in participants:
        if participant.user_id != current_user.id:
            notification_service.create_notification(
                db,
                user_id=participant.user_id,
                type="meeting_update",
                title="Meeting Updated",
                content=f"{current_user.full_name} has updated the meeting: {meeting.title}",
                related_entity_type="meeting",
                related_entity_id=meeting.id,
            )

    return updated


@router.post("/{meeting_id}/cancel", response_model=MeetingResponse)
async def cancel_meeting(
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
    await delete_livekit_room(meeting.room_name)

    participants = meeting_service.get_meeting_participants(db, meeting.id)
    for participant in participants:
        if participant.user_id != current_user.id:
            notification_service.create_notification(
                db,
                user_id=participant.user_id,
                type="meeting_cancelled",
                title="Meeting Cancelled",
                content=f"{current_user.full_name} has cancelled the meeting: {meeting.title}",
                related_entity_type="meeting",
                related_entity_id=meeting.id,
            )

    return cancelled


@router.post("/{meeting_id}/join", response_model=MeetingParticipantResponse)
def join_meeting(
    meeting_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Mark the authorized user as joined in the meeting."""
    meeting = meeting_service.get_meeting(db, meeting_id)
    if not meeting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    if meeting.status in ("cancelled", "ended"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot join a meeting that is {meeting.status}",
        )
    if not meeting_service.can_join_meeting(db, meeting_id, current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to join this meeting",
        )
    participant = meeting_service.record_participant_join(db, meeting_id, current_user.id)
    if participant is not None:
        db.expunge(participant)
        db.rollback()
    return participant


@router.post("/{meeting_id}/leave", response_model=SimpleMessageResponse)
def leave_meeting(
    meeting_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Record the current user leaving the meeting."""
    meeting = meeting_service.get_meeting(db, meeting_id)
    if not meeting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    participant = meeting_service.record_participant_leave(db, meeting_id, current_user.id)
    if not participant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not a participant of this meeting",
        )
    return SimpleMessageResponse(message="Left meeting")


@router.post("/{meeting_id}/end", response_model=MeetingResponse)
async def end_meeting(
    request: Request,
    meeting_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """End a meeting for all participants. Host/creator only."""
    meeting = meeting_service.get_meeting(db, meeting_id)
    if not meeting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    if not meeting_service.is_meeting_host(db, meeting_id, current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the meeting host can end this meeting",
        )
    ended = meeting_service.end_meeting(db, meeting_id)
    await delete_livekit_room(meeting.room_name)

    client_ip = request.client.host if request.client else "unknown"
    audit_service.create_audit_log(
        db,
        actor_id=current_user.id,
        action="end_meeting",
        target_type="meeting",
        target_id=meeting.id,
        details=f"Ended meeting {meeting.title}",
        ip_address=client_ip,
    )
    return ended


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
    return meeting_service.get_meeting_participants_enriched(db, meeting_id)


@router.post("/{meeting_id}/participants", response_model=MeetingParticipantResponse)
def add_meeting_participant(
    meeting_id: int,
    user_id: Optional[int] = None,
    payload: Optional[MeetingParticipantAdd] = Body(default=None),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Add a participant to a meeting. Only the creator/host can add participants."""
    target_user_id = payload.user_id if payload is not None else user_id
    if target_user_id is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="user_id is required",
        )

    meeting = meeting_service.get_meeting(db, meeting_id)
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found",
        )
    if not meeting_service.is_meeting_host(db, meeting_id, current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the meeting host can add participants",
        )
    if meeting.status in ("ended", "cancelled"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot modify participants of an ended or cancelled meeting",
        )
    user = db.query(User).filter(User.id == target_user_id, User.is_active == True).first()  # noqa: E712
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    participant = meeting_service.add_participant(db, meeting_id, target_user_id)

    if target_user_id != current_user.id:
        notification_service.create_notification(
            db,
            user_id=target_user_id,
            type="meeting_invitation",
            title="You've been added to a meeting",
            content=f"{current_user.full_name} added you to: {meeting.title}",
            related_entity_type="meeting",
            related_entity_id=meeting.id,
        )

    return participant


@router.delete("/{meeting_id}/participants/{user_id}", response_model=SimpleMessageResponse)
async def remove_meeting_participant(
    meeting_id: int,
    user_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Remove a participant from a meeting (host only)."""
    meeting = meeting_service.get_meeting(db, meeting_id)
    if not meeting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    if not meeting_service.is_meeting_host(db, meeting_id, current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the meeting host can remove participants",
        )
    if user_id == meeting.created_by:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot remove the meeting creator",
        )
    if meeting.status in ("ended", "cancelled"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot remove participants from an ended or cancelled meeting",
        )
    removed = meeting_service.remove_participant(db, meeting_id, user_id)
    if not removed:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found")

    lk_removed = await remove_livekit_participant(meeting.room_name, str(user_id))
    if not lk_removed:
        return SimpleMessageResponse(
            message="Participant removed from roster (LiveKit room was unavailable to disconnect active stream)"
        )
    return SimpleMessageResponse(message="Participant removed from meeting")


@router.post("/{meeting_id}/participants/{user_id}/mute", response_model=SimpleMessageResponse)
async def mute_meeting_participant(
    meeting_id: int,
    user_id: int,
    payload: MuteParticipantRequest = Body(default=MuteParticipantRequest(muted=True)),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Mute a participant's audio track in LiveKit (host only)."""
    meeting = meeting_service.get_meeting(db, meeting_id)
    if not meeting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    if not meeting_service.is_meeting_host(db, meeting_id, current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the meeting host can mute participants",
        )
    if meeting.status in ("ended", "cancelled"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot mute participants in an ended or cancelled meeting",
        )
    is_participant = (
        meeting.created_by == user_id
        or db.query(MeetingParticipant)
        .filter(
            MeetingParticipant.meeting_id == meeting_id,
            MeetingParticipant.user_id == user_id,
        )
        .first()
        is not None
    )
    if not is_participant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Participant not found in this meeting",
        )
    await mute_livekit_participant_audio(meeting.room_name, str(user_id), muted=payload.muted)
    return SimpleMessageResponse(message="Participant mute state updated")


@router.post("/token", response_model=LiveKitTokenResponse)
def get_livekit_token(
    request: Request,
    token_request: LiveKitTokenRequest,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Generate a short-lived, room-scoped LiveKit participant token after authorization."""
    client_ip = request.client.host if request.client else "unknown"
    if not check_rate_limit(
        "meeting_token",
        f"{current_user.id}:{client_ip}",
        settings.rate_limit_token_max,
        settings.rate_limit_token_window,
    ):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many meeting token requests. Please wait and try again.",
        )

    meeting = meeting_service.get_meeting(db, token_request.meeting_id)
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found",
        )
    if meeting.status in ("cancelled", "ended"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Meeting is {meeting.status}",
        )

    if not meeting_service.can_join_meeting(db, token_request.meeting_id, current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to join this meeting",
        )

    is_host = meeting_service.is_meeting_host(db, token_request.meeting_id, current_user.id)
    room_name = build_room_name(token_request.meeting_id)
    participant_identity = str(current_user.id)
    participant_name = (token_request.participant_name or "").strip() or current_user.full_name
    # Release DB connection back to pool before leaving sync thread
    db.rollback()

    token = generate_livekit_token(
        room_name=room_name,
        participant_identity=participant_identity,
        participant_name=participant_name,
        ttl_seconds=3600,
        is_host=is_host,
    )

    return LiveKitTokenResponse(
        token=token,
        room_name=room_name,
        participant_identity=participant_identity,
        livekit_url=settings.effective_livekit_public_url,
        is_host=is_host,
    )
