"""Database configuration using SQLAlchemy."""

from sqlalchemy import create_engine, Column, Integer, String, DateTime, Boolean
from sqlalchemy.orm import sessionmaker
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.sql import func as sa_func

from app.config import get_database_url

# Create engine with appropriate settings
engine = create_engine(
    get_database_url(),
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
    echo=False,
)

# Session factory
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Base class for SQLAlchemy models
Base = declarative_base()


# Mixin for created_at and updated_at columns
class TimestampMixin:
    created_at = Column(DateTime(timezone=True), server_default=sa_func.now(), nullable=False)
    updated_at = Column(
        DateTime(timezone=True), server_default=sa_func.now(), onupdate=sa_func.now(), nullable=False
    )


# Role enum
ROLE_ADMIN = "ADMIN"
ROLE_EMPLOYEE = "EMPLOYEE"

ROLE_CHOICES = [ROLE_ADMIN, ROLE_EMPLOYEE]


# User model
class User(TimestampMixin, Base):
    """User model for authentication and authorization."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(100), nullable=False)
    email = Column(String(254), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default=ROLE_EMPLOYEE)
    is_active = Column(Boolean, nullable=False, default=True)

    def verify_password(self, password: str) -> bool:
        """Verify a password against the hashed password."""
        from argon2 import PasswordHasher
        hasher = PasswordHasher()
        try:
            return hasher.verify(self.hashed_password, password)
        except Exception:
            return False

    def set_password(self, password: str) -> None:
        """Hash and set the password."""
        from argon2 import PasswordHasher
        hasher = PasswordHasher()
        self.hashed_password = hasher.hash(password)


# Role model
class Role(TimestampMixin, Base):
    """Role model for authorization."""

    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(20), unique=True, nullable=False, index=True)
    description = Column(String(100), nullable=True)

    # Predefined role instances
    @staticmethod
    def admin() -> "Role":
        return Role(id=1, name=ROLE_ADMIN, description="Administrator with full access")

    @staticmethod
    def employee() -> "Role":
        return Role(id=2, name=ROLE_EMPLOYEE, description="Regular employee")


# Dependency to get DB session per request
def get_db():
    """Yield a database session for dependency injection."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ============================================================================
# Phase 3: LiveKit Video Conferencing Models
# ============================================================================

class Meeting(TimestampMixin, Base):
    """Meeting model for video conferencing."""

    __tablename__ = "meetings"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    description = Column(String(1000), nullable=True)
    room_name = Column(String(100), unique=True, nullable=False, index=True)
    created_by = Column(Integer, nullable=False, index=True)
    scheduled_start = Column(DateTime(timezone=True), nullable=True)
    scheduled_end = Column(DateTime(timezone=True), nullable=True)
    status = Column(String(20), nullable=False, default="scheduled")  # scheduled, active, ended, cancelled
    is_recording = Column(Boolean, nullable=False, default=False)


class MeetingParticipant(TimestampMixin, Base):
    """Meeting participant model linking users to meetings."""

    __tablename__ = "meeting_participants"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, nullable=False, index=True)
    user_id = Column(Integer, nullable=False, index=True)
    joined_at = Column(DateTime(timezone=True), nullable=True)
    left_at = Column(DateTime(timezone=True), nullable=True)
    is_host = Column(Boolean, nullable=False, default=False)


# ============================================================================
# Phase 4: Team Chat Models
# ============================================================================

class Conversation(TimestampMixin, Base):
    """Conversation model for direct and group chats."""

    __tablename__ = "conversations"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=True)  # Null for direct conversations
    is_group = Column(Boolean, nullable=False, default=False)
    created_by = Column(Integer, nullable=False, index=True)


class ConversationParticipant(TimestampMixin, Base):
    """Conversation participant model linking users to conversations."""

    __tablename__ = "conversation_participants"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, nullable=False, index=True)
    user_id = Column(Integer, nullable=False, index=True)
    unread_count = Column(Integer, nullable=False, default=0)
    last_read_at = Column(DateTime(timezone=True), nullable=True)


class Message(TimestampMixin, Base):
    """Message model for persistent chat history."""

    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, nullable=False, index=True)
    sender_id = Column(Integer, nullable=False, index=True)
    content = Column(String(4000), nullable=False)
    message_type = Column(String(20), nullable=False, default="text")  # text, system, file
    edited_at = Column(DateTime(timezone=True), nullable=True)
    is_deleted = Column(Boolean, nullable=False, default=False)