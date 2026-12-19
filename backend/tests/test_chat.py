"""Phase 4: Team Chat tests.

These tests use an in-memory SQLite database to verify conversation creation,
message sending/retrieval, editing, deletion, and unread count management
without requiring PostgreSQL, Redis, or WebSocket connections.
"""

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, User, Conversation, ConversationParticipant, Message
from app.schemas import ConversationCreate, MessageCreate
from app.services import conversation_service, message_service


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
def user1(db_session):
    """Create test user 1."""
    user = User(
        full_name="Alice",
        email="alice@test.com",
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
def user2(db_session):
    """Create test user 2."""
    user = User(
        full_name="Bob",
        email="bob@test.com",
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
def user3(db_session):
    """Create test user 3."""
    user = User(
        full_name="Carol",
        email="carol@test.com",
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


# --- Conversation Creation Tests ---

def test_create_direct_conversation(db_session, user1, user2):
    """Test creating a direct (1-to-1) conversation."""
    conv_data = ConversationCreate(
        name=None,
        is_group=False,
        participant_ids=[user2.id],
    )
    conversation = conversation_service.create_conversation(
        db_session, conv_data, user1.id
    )
    assert conversation.id is not None
    assert conversation.is_group is False
    assert conversation.created_by == user1.id

    # Both users should be participants
    participants = conversation_service.get_conversation_participants(
        db_session, conversation.id
    )
    assert len(participants) == 2


def test_create_group_conversation(db_session, user1, user2, user3):
    """Test creating a group conversation."""
    conv_data = ConversationCreate(
        name="Project Team",
        is_group=True,
        participant_ids=[user2.id, user3.id],
    )
    conversation = conversation_service.create_conversation(
        db_session, conv_data, user1.id
    )
    assert conversation.id is not None
    assert conversation.is_group is True
    assert conversation.name == "Project Team"

    participants = conversation_service.get_conversation_participants(
        db_session, conversation.id
    )
    assert len(participants) == 3  # creator + user2 + user3


def test_create_direct_conversation_wrong_participant_count(db_session, user1, user2, user3):
    """Test that direct conversations require exactly one other participant."""
    conv_data = ConversationCreate(
        name=None,
        is_group=False,
        participant_ids=[user2.id, user3.id],  # Two others - invalid for direct
    )
    with pytest.raises(Exception) as exc_info:
        conversation_service.create_conversation(db_session, conv_data, user1.id)
    assert exc_info.value is not None


# --- Conversation Retrieval Tests ---

def test_get_conversation(db_session, user1, user2):
    """Test retrieving a conversation by ID."""
    conv_data = ConversationCreate(
        name=None,
        is_group=False,
        participant_ids=[user2.id],
    )
    conversation = conversation_service.create_conversation(
        db_session, conv_data, user1.id
    )
    retrieved = conversation_service.get_conversation(db_session, conversation.id)
    assert retrieved is not None
    assert retrieved.id == conversation.id


def test_get_conversation_not_found(db_session):
    """Test retrieving a non-existent conversation."""
    conversation = conversation_service.get_conversation(db_session, 99999)
    assert conversation is None


# --- Conversation Listing Tests ---

def test_list_conversations(db_session, user1, user2):
    """Test listing conversations a user participates in."""
    conversation_service.create_conversation(
        db_session,
        ConversationCreate(name=None, is_group=False, participant_ids=[user2.id]),
        user1.id,
    )
    conversation_service.create_conversation(
        db_session,
        ConversationCreate(name="Group Chat", is_group=True, participant_ids=[user2.id]),
        user1.id,
    )

    conversations = conversation_service.list_conversations(db_session, user1.id)
    assert len(conversations) == 2


# --- Conversation Membership Tests ---

def test_is_conversation_member(db_session, user1, user2):
    """Test checking conversation membership."""
    conversation = conversation_service.create_conversation(
        db_session,
        ConversationCreate(name=None, is_group=False, participant_ids=[user2.id]),
        user1.id,
    )
    assert conversation_service.is_conversation_member(db_session, conversation.id, user1.id) is True
    assert conversation_service.is_conversation_member(db_session, conversation.id, user2.id) is True
    assert conversation_service.is_conversation_member(db_session, conversation.id, 99999) is False


# --- Message Creation Tests ---

def test_create_message(db_session, user1, user2):
    """Test creating a new message in a conversation."""
    conversation = conversation_service.create_conversation(
        db_session,
        ConversationCreate(name=None, is_group=False, participant_ids=[user2.id]),
        user1.id,
    )
    message_data = MessageCreate(
        conversation_id=conversation.id,
        content="Hello, Bob!",
        message_type="text",
    )
    message = message_service.create_message(
        db_session, conversation.id, user1.id, message_data
    )
    assert message.id is not None
    assert message.content == "Hello, Bob!"
    assert message.sender_id == user1.id
    assert message.conversation_id == conversation.id
    assert message.is_deleted is False
    assert message.edited_at is None


def test_create_message_non_member_rejected(db_session, user1, user2, user3):
    """Test that non-members cannot send messages to a conversation."""
    conversation = conversation_service.create_conversation(
        db_session,
        ConversationCreate(name=None, is_group=False, participant_ids=[user2.id]),
        user1.id,
    )
    # user3 is not a member
    message_data = MessageCreate(
        conversation_id=conversation.id,
        content="Unauthorized message",
        message_type="text",
    )
    with pytest.raises(Exception) as exc_info:
        message_service.create_message(db_session, conversation.id, user3.id, message_data)
    assert exc_info.value is not None


def test_create_message_conversation_not_found(db_session, user1):
    """Test creating a message in a non-existent conversation."""
    message_data = MessageCreate(
        conversation_id=99999,
        content="Ghost message",
        message_type="text",
    )
    with pytest.raises(Exception) as exc_info:
        message_service.create_message(db_session, 99999, user1.id, message_data)
    assert exc_info.value is not None


# --- Message Listing Tests ---

def test_list_messages(db_session, user1, user2):
    """Test listing messages in a conversation."""
    conversation = conversation_service.create_conversation(
        db_session,
        ConversationCreate(name=None, is_group=False, participant_ids=[user2.id]),
        user1.id,
    )
    message_service.create_message(
        db_session, conversation.id, user1.id,
        MessageCreate(conversation_id=conversation.id, content="First message", message_type="text"),
    )
    message_service.create_message(
        db_session, conversation.id, user2.id,
        MessageCreate(conversation_id=conversation.id, content="Second message", message_type="text"),
    )

    messages = message_service.list_messages(db_session, conversation.id)
    assert len(messages) == 2


# --- Message Editing Tests ---

def test_edit_message(db_session, user1, user2):
    """Test editing a message."""
    conversation = conversation_service.create_conversation(
        db_session,
        ConversationCreate(name=None, is_group=False, participant_ids=[user2.id]),
        user1.id,
    )
    message = message_service.create_message(
        db_session, conversation.id, user1.id,
        MessageCreate(conversation_id=conversation.id, content="Original", message_type="text"),
    )
    edited = message_service.edit_message(db_session, message.id, user1.id, "Updated content")
    assert edited is not None
    assert edited.content == "Updated content"
    assert edited.edited_at is not None


def test_edit_message_non_sender_rejected(db_session, user1, user2):
    """Test that non-senders cannot edit a message."""
    conversation = conversation_service.create_conversation(
        db_session,
        ConversationCreate(name=None, is_group=False, participant_ids=[user2.id]),
        user1.id,
    )
    message = message_service.create_message(
        db_session, conversation.id, user1.id,
        MessageCreate(conversation_id=conversation.id, content="Original", message_type="text"),
    )
    with pytest.raises(Exception) as exc_info:
        message_service.edit_message(db_session, message.id, user2.id, "Hacked content")
    assert exc_info.value is not None


# --- Message Deletion Tests ---

def test_delete_message(db_session, user1, user2):
    """Test soft-deleting a message."""
    conversation = conversation_service.create_conversation(
        db_session,
        ConversationCreate(name=None, is_group=False, participant_ids=[user2.id]),
        user1.id,
    )
    message = message_service.create_message(
        db_session, conversation.id, user1.id,
        MessageCreate(conversation_id=conversation.id, content="To delete", message_type="text"),
    )
    deleted = message_service.delete_message(db_session, message.id, user1.id)
    assert deleted is not None
    assert deleted.is_deleted is True


def test_delete_message_non_sender_rejected(db_session, user1, user2):
    """Test that non-senders cannot delete a message."""
    conversation = conversation_service.create_conversation(
        db_session,
        ConversationCreate(name=None, is_group=False, participant_ids=[user2.id]),
        user1.id,
    )
    message = message_service.create_message(
        db_session, conversation.id, user1.id,
        MessageCreate(conversation_id=conversation.id, content="To delete", message_type="text"),
    )
    with pytest.raises(Exception) as exc_info:
        message_service.delete_message(db_session, message.id, user2.id)
    assert exc_info.value is not None


# --- Unread Count Tests ---

def test_increment_unread_count(db_session, user1, user2):
    """Test that unread count increments for recipients."""
    conversation = conversation_service.create_conversation(
        db_session,
        ConversationCreate(name=None, is_group=False, participant_ids=[user2.id]),
        user1.id,
    )
    message_service.create_message(
        db_session, conversation.id, user1.id,
        MessageCreate(conversation_id=conversation.id, content="Hello", message_type="text"),
    )

    # user2 should have 1 unread message
    participant = (
        db_session.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == conversation.id,
            ConversationParticipant.user_id == user2.id,
        )
        .first()
    )
    assert participant.unread_count == 1


def test_mark_as_read(db_session, user1, user2):
    """Test marking messages as read."""
    conversation = conversation_service.create_conversation(
        db_session,
        ConversationCreate(name=None, is_group=False, participant_ids=[user2.id]),
        user1.id,
    )
    message_service.create_message(
        db_session, conversation.id, user1.id,
        MessageCreate(conversation_id=conversation.id, content="Hello", message_type="text"),
    )

    # Mark as read for user2
    message_service.mark_as_read(db_session, conversation.id, user2.id)

    participant = (
        db_session.query(ConversationParticipant)
        .filter(
            ConversationParticipant.conversation_id == conversation.id,
            ConversationParticipant.user_id == user2.id,
        )
        .first()
    )
    assert participant.unread_count == 0
    assert participant.last_read_at is not None