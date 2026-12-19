"""Meeting service layer - business logic for video conferencing."""

import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.database import Meeting, MeetingParticipant, User
from app.schemas import MeetingCreate, MeetingUpdate
from app.livekit import build_room_name


def create_meeting(db: Session, meeting_data: MeetingCreate, created_by: int) -> Meeting:
    """Create a new meeting with a unique LiveKit room name."""
    room_name = build_room_name(0)  # placeholder; will be set after ID assignment

    meeting = Meeting(
        title=meeting_data.title,
        description=meeting_data.description,
        room_name="",  # set after flush to get ID
        created_by=created_by,
        scheduled_start=meeting_data.scheduled_start,
        scheduled_end=meeting_data.scheduled_end,
        status="scheduled",
        is_recording=False,
    )
    db.add(meeting)
    db.flush()  # get the ID without committing

    # Generate deterministic room name now that we have the ID
    meeting.room_name = build_room_name(meeting.id)

    # Add creator as host participant
    participant = MeetingParticipant(
        meeting_id=meeting.id,
        user_id=created_by,
        is_host=True,
    )
    db.add(participant)
    db.commit()
    db.refresh(meeting)
    return meeting


def get_meeting(db: Session, meeting_id: int) -> Meeting | None:
    """Get a meeting by ID."""
    return db.query(Meeting).filter(Meeting.id == meeting_id).first()


def get_meeting_by_room_name(db: Session, room_name: str) -> Meeting | None:
    """Get a meeting by LiveKit room name."""
    return db.query(Meeting).filter(Meeting.room_name == room_name).first()


def list_meetings(
    db: Session,
    skip: int = 0,
    limit: int = 100,
    created_by: int | None = None,
    status: str | None = None,
) -> list[Meeting]:
    """List meetings with optional filtering."""
    query = db.query(Meeting)
    if created_by is not None:
        query = query.filter(Meeting.created_by == created_by)
    if status is not None:
        query = query.filter(Meeting.status == status)
    return query.offset(skip).limit(limit).all()


def update_meeting(db: Session, meeting_id: int, meeting_data: MeetingUpdate) -> Meeting | None:
    """Update an existing meeting."""
    meeting = get_meeting(db, meeting_id)
    if not meeting:
        return None

    update_data = meeting_data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(meeting, field, value)

    db.commit()
    db.refresh(meeting)
    return meeting


def cancel_meeting(db: Session, meeting_id: int) -> Meeting | None:
    """Cancel a meeting (set status to cancelled)."""
    meeting = get_meeting(db, meeting_id)
    if not meeting:
        return None
    meeting.status = "cancelled"
    db.commit()
    db.refresh(meeting)
    return meeting


def add_participant(
    db: Session,
    meeting_id: int,
    user_id: int,
    is_host: bool = False,
) -> MeetingParticipant | None:
    """Add a participant to a meeting."""
    meeting = get_meeting(db, meeting_id)
    if not meeting:
        return None

    # Check if participant already exists
    existing = (
        db.query(MeetingParticipant)
        .filter(MeetingParticipant.meeting_id == meeting_id, MeetingParticipant.user_id == user_id)
        .first()
    )
    if existing:
        return existing

    participant = MeetingParticipant(
        meeting_id=meeting_id,
        user_id=user_id,
        is_host=is_host,
    )
    db.add(participant)
    db.commit()
    db.refresh(participant)
    return participant


def get_meeting_participants(db: Session, meeting_id: int) -> list[MeetingParticipant]:
    """Get all participants for a meeting."""
    return (
        db.query(MeetingParticipant)
        .filter(MeetingParticipant.meeting_id == meeting_id)
        .all()
    )


def can_join_meeting(db: Session, meeting_id: int, user_id: int) -> bool:
    """Check if a user is authorized to join a meeting."""
    meeting = get_meeting(db, meeting_id)
    if not meeting:
        return False
    if meeting.status == "cancelled":
        return False
    # Check if user is a participant
    participant = (
        db.query(MeetingParticipant)
        .filter(MeetingParticipant.meeting_id == meeting_id, MeetingParticipant.user_id == user_id)
        .first()
    )
    return participant is not None