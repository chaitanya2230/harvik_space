"""Meeting invitation service layer - business logic for meeting invitations."""

from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.database import Meeting, MeetingInvitation, MeetingParticipant, User


def create_invitation(
    db: Session,
    meeting_id: int,
    inviter_id: int,
    invitee_id: int,
) -> MeetingInvitation:
    """Create a meeting invitation."""
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found",
        )
    if meeting.status in ("cancelled", "ended"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot invite users to a {meeting.status} meeting",
        )

    if meeting.created_by != inviter_id:
        participant = (
            db.query(MeetingParticipant)
            .filter(
                MeetingParticipant.meeting_id == meeting_id,
                MeetingParticipant.user_id == inviter_id,
            )
            .first()
        )
        if not participant:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to invite participants to this meeting",
            )

    if invitee_id == inviter_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot invite yourself",
        )

    invitee = db.query(User).filter(User.id == invitee_id, User.is_active == True).first()  # noqa: E712
    if not invitee:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitee not found",
        )

    existing = (
        db.query(MeetingInvitation)
        .filter(
            MeetingInvitation.meeting_id == meeting_id,
            MeetingInvitation.invitee_id == invitee_id,
            MeetingInvitation.status == "pending",
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invitation already exists for this user",
        )

    invitation = MeetingInvitation(
        meeting_id=meeting_id,
        inviter_id=inviter_id,
        invitee_id=invitee_id,
        status="pending",
    )
    db.add(invitation)
    db.commit()
    db.refresh(invitation)
    return invitation


def get_invitation(db: Session, invitation_id: int) -> MeetingInvitation | None:
    """Get a meeting invitation by ID."""
    return db.query(MeetingInvitation).filter(MeetingInvitation.id == invitation_id).first()


def _enrich_invitations(db: Session, invitations: list[MeetingInvitation]) -> list[dict]:
    """Attach meeting, inviter, and invitee summaries avoiding N+1 queries."""
    if not invitations:
        return []
    user_ids = set()
    meeting_ids = set()
    for inv in invitations:
        user_ids.add(inv.inviter_id)
        user_ids.add(inv.invitee_id)
        meeting_ids.add(inv.meeting_id)

    users = {u.id: u for u in db.query(User).filter(User.id.in_(user_ids)).all()}
    meetings = {m.id: m for m in db.query(Meeting).filter(Meeting.id.in_(meeting_ids)).all()}

    results = []
    for inv in invitations:
        inviter = users.get(inv.inviter_id)
        invitee = users.get(inv.invitee_id)
        meeting = meetings.get(inv.meeting_id)
        results.append(
            {
                "id": inv.id,
                "meeting_id": inv.meeting_id,
                "inviter_id": inv.inviter_id,
                "invitee_id": inv.invitee_id,
                "status": inv.status,
                "responded_at": inv.responded_at,
                "created_at": inv.created_at,
                "updated_at": inv.updated_at,
                "inviter": (
                    {"id": inviter.id, "full_name": inviter.full_name, "email": inviter.email}
                    if inviter
                    else None
                ),
                "invitee": (
                    {"id": invitee.id, "full_name": invitee.full_name, "email": invitee.email}
                    if invitee
                    else None
                ),
                "meeting": (
                    {
                        "id": meeting.id,
                        "title": meeting.title,
                        "room_name": meeting.room_name,
                        "status": meeting.status,
                        "scheduled_start": meeting.scheduled_start,
                    }
                    if meeting
                    else None
                ),
            }
        )
    return results


def list_invitations_for_user(
    db: Session,
    user_id: int,
    skip: int = 0,
    limit: int = 100,
    include_responded: bool = False,
) -> list[MeetingInvitation]:
    """List invitations for a user (pending by default)."""
    query = db.query(MeetingInvitation).filter(MeetingInvitation.invitee_id == user_id)
    if not include_responded:
        query = query.filter(MeetingInvitation.status == "pending")
    return query.order_by(MeetingInvitation.created_at.desc()).offset(skip).limit(limit).all()


def list_invitations_for_user_enriched(
    db: Session,
    user_id: int,
    skip: int = 0,
    limit: int = 100,
    include_responded: bool = True,
) -> list[dict]:
    """List invitations for a user with embedded meeting and inviter info."""
    items = list_invitations_for_user(
        db, user_id=user_id, skip=skip, limit=limit, include_responded=include_responded
    )
    return _enrich_invitations(db, items)


def list_invitations_for_meeting(
    db: Session,
    meeting_id: int,
    skip: int = 0,
    limit: int = 100,
) -> list[MeetingInvitation]:
    """List all invitations for a meeting."""
    return (
        db.query(MeetingInvitation)
        .filter(MeetingInvitation.meeting_id == meeting_id)
        .order_by(MeetingInvitation.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


def list_invitations_for_meeting_enriched(
    db: Session,
    meeting_id: int,
    skip: int = 0,
    limit: int = 100,
) -> list[dict]:
    """List invitations for a meeting with embedded user and meeting details."""
    items = list_invitations_for_meeting(db, meeting_id=meeting_id, skip=skip, limit=limit)
    return _enrich_invitations(db, items)


def enrich_single_invitation(db: Session, invitation: MeetingInvitation) -> dict:
    """Enrich a single invitation record."""
    return _enrich_invitations(db, [invitation])[0]


def respond_to_invitation(
    db: Session,
    invitation_id: int,
    user_id: int,
    action: str,
) -> MeetingInvitation:
    """Accept or decline a meeting invitation (invitee only)."""
    invitation = get_invitation(db, invitation_id)
    if not invitation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation not found",
        )

    if invitation.invitee_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to respond to this invitation",
        )

    if invitation.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invitation already {invitation.status}",
        )

    if action not in ("accept", "decline"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid action. Must be 'accept' or 'decline'.",
        )

    invitation.status = "accepted" if action == "accept" else "declined"
    invitation.responded_at = datetime.now(timezone.utc)

    if action == "accept":
        existing_participant = (
            db.query(MeetingParticipant)
            .filter(
                MeetingParticipant.meeting_id == invitation.meeting_id,
                MeetingParticipant.user_id == user_id,
            )
            .first()
        )
        if not existing_participant:
            db.add(
                MeetingParticipant(
                    meeting_id=invitation.meeting_id,
                    user_id=user_id,
                    is_host=False,
                )
            )

    db.commit()
    db.refresh(invitation)
    return invitation
