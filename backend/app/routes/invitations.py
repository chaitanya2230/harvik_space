"""Meeting invitation routes (Phase 5)."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.auth import get_current_active_user, get_db
from app.config import settings
from app.database import Meeting, MeetingParticipant, User
from app.redis_client import check_rate_limit
from app.schemas import (
    InvitationAction,
    MeetingInvitationCreate,
    MeetingInvitationResponse,
)
from app.services import invitation_service, notification_service

router = APIRouter(prefix="/api/invitations", tags=["invitations"])


@router.post("", response_model=MeetingInvitationResponse, status_code=status.HTTP_201_CREATED)
def create_invitation(
    request: Request,
    invitation_data: MeetingInvitationCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Create a meeting invitation."""
    client_ip = request.client.host if request.client else "unknown"
    if not check_rate_limit(
        "invitation",
        f"{current_user.id}:{client_ip}",
        settings.rate_limit_invite_max,
        settings.rate_limit_invite_window,
    ):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many invitations sent. Please wait and try again.",
        )

    invitation = invitation_service.create_invitation(
        db,
        meeting_id=invitation_data.meeting_id,
        inviter_id=current_user.id,
        invitee_id=invitation_data.invitee_id,
    )

    enriched = invitation_service.enrich_single_invitation(db, invitation)
    meeting_title = (
        enriched["meeting"]["title"]
        if isinstance(enriched, dict) and isinstance(enriched.get("meeting"), dict)
        else f"meeting #{invitation_data.meeting_id}"
    )

    notification_service.create_notification(
        db,
        user_id=invitation_data.invitee_id,
        type="invitation",
        title="Meeting Invitation",
        content=f"{current_user.full_name} has invited you to {meeting_title}",
        related_entity_type="meeting",
        related_entity_id=invitation_data.meeting_id,
    )

    return enriched


@router.get("", response_model=List[MeetingInvitationResponse])
def list_invitations(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    include_responded: bool = True,
):
    """List invitations for the current user."""
    return invitation_service.list_invitations_for_user_enriched(
        db, user_id=current_user.id, skip=skip, limit=limit, include_responded=include_responded
    )


@router.get("/meeting/{meeting_id}", response_model=List[MeetingInvitationResponse])
def list_meeting_invitations(
    meeting_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
):
    """List all invitations for a meeting (creator or participant only)."""
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found",
        )
    if meeting.created_by != current_user.id:
        participant = (
            db.query(MeetingParticipant)
            .filter(
                MeetingParticipant.meeting_id == meeting_id,
                MeetingParticipant.user_id == current_user.id,
            )
            .first()
        )
        if not participant:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view invitations for this meeting",
            )

    return invitation_service.list_invitations_for_meeting_enriched(
        db, meeting_id=meeting_id, skip=skip, limit=limit
    )


@router.post("/{invitation_id}/respond", response_model=MeetingInvitationResponse)
def respond_to_invitation(
    invitation_id: int,
    action: InvitationAction,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Accept or decline a meeting invitation (invitee only)."""
    invitation = invitation_service.respond_to_invitation(
        db,
        invitation_id=invitation_id,
        user_id=current_user.id,
        action=action.action,
    )

    notification_service.create_notification(
        db,
        user_id=invitation.inviter_id,
        type="invitation",
        title=f"Invitation {action.action}ed",
        content=f"{current_user.full_name} has {action.action}ed your meeting invitation",
        related_entity_type="meeting",
        related_entity_id=invitation.meeting_id,
    )

    return invitation_service.enrich_single_invitation(db, invitation)
