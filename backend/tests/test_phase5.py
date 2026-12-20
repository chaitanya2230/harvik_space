"""Phase 5: Meeting Invitations, Notifications, and File Attachments tests.

These tests use an in-memory SQLite database to verify Phase 5 functionality
without requiring PostgreSQL, Redis, or file storage services.
"""

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, Meeting, MeetingParticipant, User
from app.services import (
    file_service,
    invitation_service,
    notification_service,
)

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
def inviter(db_session):
    """Create a test inviter user."""
    user = User(
        full_name="Inviter User",
        email="inviter@test.com",
        role="EMPLOYEE",
        is_active=True,
    )
    from argon2 import PasswordHasher
    hasher = PasswordHasher()
    user.hashed_password = hasher.hash("Pass123!")
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def invitee(db_session):
    """Create a test invitee user."""
    user = User(
        full_name="Invitee User",
        email="invitee@test.com",
        role="EMPLOYEE",
        is_active=True,
    )
    from argon2 import PasswordHasher
    hasher = PasswordHasher()
    user.hashed_password = hasher.hash("Pass123!")
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def test_meeting(db_session, inviter):
    """Create a test meeting."""
    meeting = Meeting(
        title="Test Meeting",
        description="A test meeting",
        room_name="harvik_meeting_1",
        created_by=inviter.id,
        status="scheduled",
        is_recording=False,
    )
    db_session.add(meeting)
    db_session.commit()
    db_session.refresh(meeting)
    # Add inviter as host participant
    participant = MeetingParticipant(
        meeting_id=meeting.id,
        user_id=inviter.id,
        is_host=True,
    )
    db_session.add(participant)
    db_session.commit()
    return meeting


# --- Meeting Invitation Tests ---

def test_create_invitation(db_session, inviter, invitee, test_meeting):
    """Test creating a meeting invitation."""
    invitation = invitation_service.create_invitation(
        db_session,
        meeting_id=test_meeting.id,
        inviter_id=inviter.id,
        invitee_id=invitee.id,
    )
    assert invitation.id is not None
    assert invitation.meeting_id == test_meeting.id
    assert invitation.inviter_id == inviter.id
    assert invitation.invitee_id == invitee.id
    assert invitation.status == "pending"


def test_create_invitation_non_participant_rejected(db_session, inviter, invitee, test_meeting):
    """Test that non-participants cannot create invitations."""
    # Create a third user who is not a participant
    third_user = User(
        full_name="Third User",
        email="third@test.com",
        role="EMPLOYEE",
        is_active=True,
    )
    from argon2 import PasswordHasher
    hasher = PasswordHasher()
    third_user.hashed_password = hasher.hash("Pass123!")
    db_session.add(third_user)
    db_session.commit()

    with pytest.raises(Exception) as exc_info:
        invitation_service.create_invitation(
            db_session,
            meeting_id=test_meeting.id,
            inviter_id=third_user.id,
            invitee_id=invitee.id,
        )
    assert exc_info.value is not None


def test_accept_invitation(db_session, inviter, invitee, test_meeting):
    """Test accepting a meeting invitation."""
    invitation = invitation_service.create_invitation(
        db_session,
        meeting_id=test_meeting.id,
        inviter_id=inviter.id,
        invitee_id=invitee.id,
    )
    accepted = invitation_service.respond_to_invitation(
        db_session,
        invitation_id=invitation.id,
        user_id=invitee.id,
        action="accept",
    )
    assert accepted is not None
    assert accepted.status == "accepted"
    assert accepted.responded_at is not None

    # Verify invitee was added as meeting participant
    from app.services import meeting_service
    participants = meeting_service.get_meeting_participants(db_session, test_meeting.id)
    participant_ids = [p.user_id for p in participants]
    assert invitee.id in participant_ids


def test_decline_invitation(db_session, inviter, invitee, test_meeting):
    """Test declining a meeting invitation."""
    invitation = invitation_service.create_invitation(
        db_session,
        meeting_id=test_meeting.id,
        inviter_id=inviter.id,
        invitee_id=invitee.id,
    )
    declined = invitation_service.respond_to_invitation(
        db_session,
        invitation_id=invitation.id,
        user_id=invitee.id,
        action="decline",
    )
    assert declined is not None
    assert declined.status == "declined"

    # Verify invitee was NOT added as meeting participant
    from app.services import meeting_service
    participants = meeting_service.get_meeting_participants(db_session, test_meeting.id)
    participant_ids = [p.user_id for p in participants]
    assert invitee.id not in participant_ids


def test_respond_to_invitation_non_invitee_rejected(db_session, inviter, invitee, test_meeting):
    """Test that non-invitees cannot respond to invitations."""
    # Create a third user
    third_user = User(
        full_name="Third User",
        email="third@test.com",
        role="EMPLOYEE",
        is_active=True,
    )
    from argon2 import PasswordHasher
    hasher = PasswordHasher()
    third_user.hashed_password = hasher.hash("Pass123!")
    db_session.add(third_user)
    db_session.commit()

    invitation = invitation_service.create_invitation(
        db_session,
        meeting_id=test_meeting.id,
        inviter_id=inviter.id,
        invitee_id=invitee.id,
    )

    with pytest.raises(Exception) as exc_info:
        invitation_service.respond_to_invitation(
            db_session,
            invitation_id=invitation.id,
            user_id=third_user.id,
            action="accept",
        )
    assert exc_info.value is not None


def test_list_invitations_for_user(db_session, inviter, invitee, test_meeting):
    """Test listing invitations for a user."""
    invitation_service.create_invitation(
        db_session,
        meeting_id=test_meeting.id,
        inviter_id=inviter.id,
        invitee_id=invitee.id,
    )
    invitations = invitation_service.list_invitations_for_user(
        db_session, user_id=invitee.id
    )
    assert len(invitations) == 1
    assert invitations[0].invitee_id == invitee.id


# --- Notification Tests ---

def test_create_notification(db_session, invitee):
    """Test creating a notification."""
    notification = notification_service.create_notification(
        db_session,
        user_id=invitee.id,
        type="invitation",
        title="Meeting Invitation",
        content="You have been invited to a meeting",
        related_entity_type="meeting",
        related_entity_id=1,
    )
    assert notification.id is not None
    assert notification.user_id == invitee.id
    assert notification.type == "invitation"
    assert notification.title == "Meeting Invitation"
    assert notification.is_read is False


def test_list_notifications_for_user(db_session, invitee):
    """Test listing notifications for a user."""
    notification_service.create_notification(
        db_session,
        user_id=invitee.id,
        type="invitation",
        title="Test Notification",
        content="Test content",
    )
    notification_service.create_notification(
        db_session,
        user_id=invitee.id,
        type="message",
        title="New Message",
        content="You have a new message",
    )
    notifications = notification_service.list_notifications_for_user(
        db_session, user_id=invitee.id
    )
    assert len(notifications) == 2


def test_mark_notification_as_read(db_session, invitee):
    """Test marking a notification as read."""
    notification = notification_service.create_notification(
        db_session,
        user_id=invitee.id,
        type="invitation",
        title="Test Notification",
    )
    assert notification.is_read is False

    marked = notification_service.mark_notification_as_read(
        db_session,
        notification_id=notification.id,
        user_id=invitee.id,
    )
    assert marked.is_read is True
    assert marked.read_at is not None


def test_mark_all_as_read(db_session, invitee):
    """Test marking all notifications as read."""
    notification_service.create_notification(
        db_session, user_id=invitee.id, type="invitation", title="Notif 1"
    )
    notification_service.create_notification(
        db_session, user_id=invitee.id, type="message", title="Notif 2"
    )

    count = notification_service.mark_all_as_read(db_session, user_id=invitee.id)
    assert count == 2

    # Verify all are read
    notifications = notification_service.list_notifications_for_user(
        db_session, user_id=invitee.id
    )
    for n in notifications:
        assert n.is_read is True


def test_get_unread_count(db_session, invitee):
    """Test getting unread notification count."""
    assert notification_service.get_unread_count(db_session, user_id=invitee.id) == 0

    notification_service.create_notification(
        db_session, user_id=invitee.id, type="invitation", title="Notif 1"
    )
    notification_service.create_notification(
        db_session, user_id=invitee.id, type="message", title="Notif 2"
    )
    assert notification_service.get_unread_count(db_session, user_id=invitee.id) == 2

    notification_service.mark_all_as_read(db_session, user_id=invitee.id)
    assert notification_service.get_unread_count(db_session, user_id=invitee.id) == 0


def test_mark_notification_as_read_non_owner_rejected(db_session, inviter, invitee):
    """Test that non-owners cannot mark notifications as read."""
    notification = notification_service.create_notification(
        db_session,
        user_id=invitee.id,
        type="invitation",
        title="Test Notification",
    )

    with pytest.raises(Exception) as exc_info:
        notification_service.mark_notification_as_read(
            db_session,
            notification_id=notification.id,
            user_id=inviter.id,
        )
    assert exc_info.value is not None


# --- File Service Tests ---

def test_validate_file_invalid_extension(db_session, inviter):
    """Test that invalid file extensions are rejected."""
    from io import BytesIO

    class MockUploadFile:
        def __init__(self, filename, content_type, content):
            self.filename = filename
            self.content_type = content_type
            self._content = content
            self.file = BytesIO(content)

        async def read(self):
            return self._content

        def seek(self, pos):
            self.file.seek(pos)
            self._pos = pos

        def tell(self):
            return self.file.tell()

    mock_file = MockUploadFile(
        filename="test.exe",
        content_type="application/octet-stream",
        content=b"fake executable content",
    )

    with pytest.raises(Exception) as exc_info:
        file_service.validate_file(mock_file)
    assert exc_info.value is not None


def test_validate_file_valid_extension(db_session, inviter):
    """Test that valid file extensions pass validation."""
    from io import BytesIO

    class MockUploadFile:
        def __init__(self, filename, content_type, content):
            self.filename = filename
            self.content_type = content_type
            self._content = content
            self.file = BytesIO(content)

        async def read(self):
            return self._content

        def seek(self, pos):
            self.file.seek(pos)
            self._pos = pos

        def tell(self):
            return self.file.tell()

    mock_file = MockUploadFile(
        filename="test.pdf",
        content_type="application/pdf",
        content=b"%PDF-1.4 fake pdf content",
    )

    # Should not raise
    file_service.validate_file(mock_file)
