"""Phase 3: LiveKit Video Conferencing tests.

These tests use an in-memory SQLite database to verify meeting creation,
participant management, and LiveKit token generation without requiring
PostgreSQL or a LiveKit server.
"""

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, User, Meeting, MeetingParticipant
from app.schemas import MeetingCreate, MeetingUpdate, LiveKitTokenRequest
from app.services import meeting_service
from app.livekit import generate_livekit_token, verify_livekit_token, build_room_name


# Use in-memory SQLite for testing
TEST_DATABASE_URL = "sqlite:///:memory:"


@pytest.fixture
def db_session():
    """Create an in-memory SQLite database session for testing."""
    engine = create_engine(TEST_DATABASE_URL)
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    session = SessionLocal()
    yield session
    session.close()


@pytest.fixture
def test_user(db_session):
    """Create a test employee user."""
    user = User(
        full_name="Test Employee",
        email="employee@test.com",
        role="EMPLOYEE",
        is_active=True,
    )
    from argon2 import PasswordHasher
    hasher = PasswordHasher()
    user.hashed_password = hasher.hash("TestPass123!")
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def test_admin(db_session):
    """Create a test admin user."""
    user = User(
        full_name="Test Admin",
        email="admin@test.com",
        role="ADMIN",
        is_active=True,
    )
    from argon2 import PasswordHasher
    hasher = PasswordHasher()
    user.hashed_password = hasher.hash("AdminPass123!")
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


# --- Meeting Creation Tests ---

def test_create_meeting(db_session, test_user):
    """Test creating a new meeting."""
    meeting_data = MeetingCreate(
        title="Weekly Team Sync",
        description="Weekly synchronization meeting",
    )
    meeting = meeting_service.create_meeting(db_session, meeting_data, test_user.id)
    assert meeting.id is not None
    assert meeting.title == "Weekly Team Sync"
    assert meeting.description == "Weekly synchronization meeting"
    assert meeting.room_name is not None
    assert meeting.room_name.startswith("harvik_meeting_")
    assert meeting.created_by == test_user.id
    assert meeting.status == "scheduled"
    assert meeting.is_recording is False


def test_create_meeting_generates_unique_room_name(db_session, test_user):
    """Test that each meeting gets a unique room name."""
    meeting1 = meeting_service.create_meeting(
        db_session,
        MeetingCreate(title="Meeting 1"),
        test_user.id,
    )
    meeting2 = meeting_service.create_meeting(
        db_session,
        MeetingCreate(title="Meeting 2"),
        test_user.id,
    )
    assert meeting1.room_name != meeting2.room_name


def test_get_meeting(db_session, test_user):
    """Test retrieving a meeting by ID."""
    meeting = meeting_service.create_meeting(
        db_session,
        MeetingCreate(title="Test Meeting"),
        test_user.id,
    )
    retrieved = meeting_service.get_meeting(db_session, meeting.id)
    assert retrieved is not None
    assert retrieved.id == meeting.id
    assert retrieved.title == "Test Meeting"


def test_get_meeting_not_found(db_session):
    """Test retrieving a non-existent meeting."""
    meeting = meeting_service.get_meeting(db_session, 99999)
    assert meeting is None


# --- Meeting Listing Tests ---

def test_list_meetings(db_session, test_user, test_admin):
    """Test listing meetings with filtering by creator."""
    meeting_service.create_meeting(db_session, MeetingCreate(title="Meeting A"), test_user.id)
    meeting_service.create_meeting(db_session, MeetingCreate(title="Meeting B"), test_user.id)
    meeting_service.create_meeting(db_session, MeetingCreate(title="Meeting C"), test_admin.id)

    user_meetings = meeting_service.list_meetings(db_session, created_by=test_user.id)
    assert len(user_meetings) == 2

    admin_meetings = meeting_service.list_meetings(db_session, created_by=test_admin.id)
    assert len(admin_meetings) == 1


# --- Meeting Update Tests ---

def test_update_meeting(db_session, test_user):
    """Test updating a meeting."""
    meeting = meeting_service.create_meeting(
        db_session,
        MeetingCreate(title="Original Title"),
        test_user.id,
    )
    update_data = MeetingUpdate(title="Updated Title", status="active")
    updated = meeting_service.update_meeting(db_session, meeting.id, update_data)
    assert updated is not None
    assert updated.title == "Updated Title"
    assert updated.status == "active"


def test_update_meeting_not_found(db_session):
    """Test updating a non-existent meeting."""
    update_data = MeetingUpdate(title="New Title")
    result = meeting_service.update_meeting(db_session, 99999, update_data)
    assert result is None


# --- Meeting Cancellation Tests ---

def test_cancel_meeting(db_session, test_user):
    """Test cancelling a meeting."""
    meeting = meeting_service.create_meeting(
        db_session,
        MeetingCreate(title="To Cancel"),
        test_user.id,
    )
    cancelled = meeting_service.cancel_meeting(db_session, meeting.id)
    assert cancelled is not None
    assert cancelled.status == "cancelled"


# --- Meeting Participant Tests ---

def test_add_participant(db_session, test_user, test_admin):
    """Test adding a participant to a meeting."""
    meeting = meeting_service.create_meeting(
        db_session,
        MeetingCreate(title="Team Meeting"),
        test_user.id,
    )
    participant = meeting_service.add_participant(
        db_session, meeting.id, test_admin.id, is_host=False
    )
    assert participant is not None
    assert participant.meeting_id == meeting.id
    assert participant.user_id == test_admin.id
    assert participant.is_host is False


def test_add_duplicate_participant_returns_existing(db_session, test_user, test_admin):
    """Test that adding an existing participant returns the existing record."""
    meeting = meeting_service.create_meeting(
        db_session,
        MeetingCreate(title="Team Meeting"),
        test_user.id,
    )
    # Creator is automatically added as host
    participant1 = meeting_service.add_participant(
        db_session, meeting.id, test_user.id, is_host=True
    )
    participant2 = meeting_service.add_participant(
        db_session, meeting.id, test_user.id, is_host=False
    )
    assert participant1.id == participant2.id


def test_get_meeting_participants(db_session, test_user, test_admin):
    """Test retrieving all participants for a meeting."""
    meeting = meeting_service.create_meeting(
        db_session,
        MeetingCreate(title="Team Meeting"),
        test_user.id,
    )
    meeting_service.add_participant(db_session, meeting.id, test_admin.id, is_host=False)

    participants = meeting_service.get_meeting_participants(db_session, meeting.id)
    assert len(participants) == 2  # creator + admin


def test_can_join_meeting(db_session, test_user, test_admin):
    """Test authorization check for joining a meeting."""
    meeting = meeting_service.create_meeting(
        db_session,
        MeetingCreate(title="Team Meeting"),
        test_user.id,
    )
    # Creator can join
    assert meeting_service.can_join_meeting(db_session, meeting.id, test_user.id) is True

    # Add admin as participant, then they can join
    meeting_service.add_participant(db_session, meeting.id, test_admin.id, is_host=False)
    assert meeting_service.can_join_meeting(db_session, meeting.id, test_admin.id) is True

    # Non-participant cannot join
    assert meeting_service.can_join_meeting(db_session, meeting.id, 99999) is False

    # Cancelled meeting cannot be joined
    meeting_service.cancel_meeting(db_session, meeting.id)
    assert meeting_service.can_join_meeting(db_session, meeting.id, test_user.id) is False


# --- LiveKit Token Tests ---

def test_generate_livekit_token():
    """Test LiveKit token generation and verification."""
    token = generate_livekit_token(
        room_name="harvik_meeting_1",
        participant_identity="user_42",
        participant_name="Test User",
        ttl_seconds=3600,
    )
    assert token is not None
    assert isinstance(token, str)

    payload = verify_livekit_token(token)
    assert payload is not None
    assert payload["sub"] == "user_42"
    assert payload["name"] == "Test User"
    assert payload["video"]["room"] == "harvik_meeting_1"
    assert payload["video"]["roomJoin"] is True
    assert payload["video"]["canPublish"] is True
    assert payload["video"]["canSubscribe"] is True
    assert "exp" in payload


def test_verify_tampered_livekit_token():
    """Test that tampered LiveKit tokens are rejected."""
    token = generate_livekit_token(
        room_name="harvik_meeting_1",
        participant_identity="user_42",
    )
    tampered = token[:-10] + "XXXXXXXXX"
    payload = verify_livekit_token(token[:-10] + "XXXXXXXXX") if False else verify_livekit_token(tampered)
    assert payload is None


def test_build_room_name():
    """Test room name generation from meeting ID."""
    room_name = build_room_name(42)
    assert room_name == "harvik_meeting_42"
    room_name = build_room_name(1)
    assert room_name == "harvik_meeting_1"