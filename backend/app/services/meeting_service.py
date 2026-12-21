"""Meeting service layer - business logic for video conferencing."""

from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import Meeting, MeetingParticipant, User
from app.livekit import build_room_name
from app.schemas import MeetingCreate, MeetingUpdate


def create_meeting(db: Session, meeting_data: MeetingCreate, created_by: int) -> Meeting:
    """Create a new meeting with a unique LiveKit room name."""
    meeting = Meeting(
        title=meeting_data.title.strip(),
        description=meeting_data.description,
        room_name=f"pending_{created_by}_{datetime.now(timezone.utc).timestamp()}",
        created_by=created_by,
        scheduled_start=meeting_data.scheduled_start,
        scheduled_end=meeting_data.scheduled_end,
        timezone_name=getattr(meeting_data, "timezone_name", "UTC") or "UTC",
        status="scheduled",
        is_recording=False,
    )
    db.add(meeting)
    db.flush()

    meeting.room_name = build_room_name(meeting.id)

    host_participant = MeetingParticipant(
        meeting_id=meeting.id,
        user_id=created_by,
        is_host=True,
    )
    db.add(host_participant)

    # Add optional invited participants passed at creation time
    seen_ids = {created_by}
    for uid in getattr(meeting_data, "participant_ids", []) or []:
        if uid in seen_ids:
            continue
        user = db.query(User).filter(User.id == uid, User.is_active == True).first()  # noqa: E712
        if user:
            db.add(MeetingParticipant(meeting_id=meeting.id, user_id=uid, is_host=False))
            seen_ids.add(uid)

    db.commit()
    db.refresh(meeting)
    return meeting


def get_meeting(db: Session, meeting_id: int) -> Meeting | None:
    """Get a meeting by ID."""
    return db.query(Meeting).filter(Meeting.id == meeting_id).first()


def list_meetings(
    db: Session,
    skip: int = 0,
    limit: int = 100,
    created_by: int | None = None,
    status: str | None = None,
    user_id: int | None = None,
) -> list[Meeting]:
    """List meetings with optional filtering by creator, participant user_id, or status."""
    query = db.query(Meeting)
    if user_id is not None:
        participant_meeting_ids = (
            db.query(MeetingParticipant.meeting_id)
            .filter(MeetingParticipant.user_id == user_id)
        )
        query = query.filter(
            or_(
                Meeting.created_by == user_id,
                Meeting.id.in_(participant_meeting_ids),
            )
        )
    elif created_by is not None:
        query = query.filter(Meeting.created_by == created_by)

    if status is not None:
        query = query.filter(Meeting.status == status)

    return query.order_by(Meeting.created_at.desc(), Meeting.id.desc()).offset(skip).limit(limit).all()


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def update_meeting(db: Session, meeting_id: int, meeting_data: MeetingUpdate) -> Meeting | None:
    """Update an existing meeting."""
    meeting = get_meeting(db, meeting_id)
    if not meeting:
        return None

    update_data = meeting_data.model_dump(exclude_unset=True)
    effective_start = update_data.get("scheduled_start", meeting.scheduled_start)
    effective_end = update_data.get("scheduled_end", meeting.scheduled_end)
    if effective_start is not None and effective_end is not None:
        if _ensure_utc(effective_end) <= _ensure_utc(effective_start):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="scheduled_end must be after scheduled_start",
            )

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


def end_meeting(db: Session, meeting_id: int) -> Meeting | None:
    """End an active or scheduled meeting and stamp left_at for connected participants."""
    meeting = get_meeting(db, meeting_id)
    if not meeting:
        return None
    now = datetime.now(timezone.utc)
    meeting.status = "ended"
    participants = (
        db.query(MeetingParticipant)
        .filter(
            MeetingParticipant.meeting_id == meeting_id,
            MeetingParticipant.joined_at.isnot(None),
            MeetingParticipant.left_at.is_(None),
        )
        .all()
    )
    for participant in participants:
        participant.left_at = now
    db.commit()
    db.refresh(meeting)
    return meeting


def record_participant_join(db: Session, meeting_id: int, user_id: int) -> MeetingParticipant | None:
    """Record a participant joining a meeting and mark scheduled meeting active."""
    meeting = get_meeting(db, meeting_id)
    if not meeting or meeting.status in ("cancelled", "ended"):
        return None

    participant = (
        db.query(MeetingParticipant)
        .filter(MeetingParticipant.meeting_id == meeting_id, MeetingParticipant.user_id == user_id)
        .first()
    )
    if not participant:
        return None

    participant.joined_at = datetime.now(timezone.utc)
    participant.left_at = None
    if meeting.status == "scheduled":
        meeting.status = "active"
    db.commit()
    db.refresh(participant)
    return participant


def record_participant_leave(db: Session, meeting_id: int, user_id: int) -> MeetingParticipant | None:
    """Record a participant leaving a meeting."""
    participant = (
        db.query(MeetingParticipant)
        .filter(MeetingParticipant.meeting_id == meeting_id, MeetingParticipant.user_id == user_id)
        .first()
    )
    if not participant:
        return None
    participant.left_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(participant)
    return participant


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


def remove_participant(db: Session, meeting_id: int, user_id: int) -> bool:
    """Remove a participant from a meeting."""
    participant = (
        db.query(MeetingParticipant)
        .filter(MeetingParticipant.meeting_id == meeting_id, MeetingParticipant.user_id == user_id)
        .first()
    )
    if not participant:
        return False
    db.delete(participant)
    db.commit()
    return True


def get_meeting_participants(db: Session, meeting_id: int) -> list[MeetingParticipant]:
    """Get all participants for a meeting."""
    return (
        db.query(MeetingParticipant)
        .filter(MeetingParticipant.meeting_id == meeting_id)
        .all()
    )


def get_meeting_participants_enriched(db: Session, meeting_id: int) -> list[dict]:
    """Get all participants for a meeting joined with user full_name and email."""
    rows = (
        db.query(MeetingParticipant, User)
        .join(User, MeetingParticipant.user_id == User.id)
        .filter(MeetingParticipant.meeting_id == meeting_id)
        .all()
    )
    result = []
    for p, u in rows:
        result.append(
            {
                "id": p.id,
                "meeting_id": p.meeting_id,
                "user_id": p.user_id,
                "full_name": u.full_name,
                "email": u.email,
                "joined_at": p.joined_at,
                "left_at": p.left_at,
                "is_host": p.is_host,
                "created_at": p.created_at,
                "updated_at": p.updated_at,
            }
        )
    return result


def is_meeting_host(db: Session, meeting_id: int, user_id: int) -> bool:
    """Return True if the user is the meeting creator or marked is_host."""
    meeting = get_meeting(db, meeting_id)
    if not meeting:
        return False
    if meeting.created_by == user_id:
        return True
    participant = (
        db.query(MeetingParticipant)
        .filter(
            MeetingParticipant.meeting_id == meeting_id,
            MeetingParticipant.user_id == user_id,
            MeetingParticipant.is_host == True,  # noqa: E712
        )
        .first()
    )
    return participant is not None


def can_join_meeting(db: Session, meeting_id: int, user_id: int) -> bool:
    """Check if a user is authorized to join a meeting."""
    meeting = get_meeting(db, meeting_id)
    if not meeting:
        return False
    if meeting.status in ("cancelled", "ended"):
        return False
    if meeting.created_by == user_id:
        return True
    participant = (
        db.query(MeetingParticipant)
        .filter(MeetingParticipant.meeting_id == meeting_id, MeetingParticipant.user_id == user_id)
        .first()
    )
    return participant is not None
