"""Pydantic schemas for request/response validation."""

from datetime import datetime
from pydantic import BaseModel, EmailStr, Field


class UserBase(BaseModel):
    """Base user schema with common fields."""
    full_name: str = Field(..., min_length=1, max_length=100)
    email: EmailStr
    role: str = Field(default="EMPLOYEE", pattern="^(ADMIN|EMPLOYEE)$")
    is_active: bool = True


class UserCreate(UserBase):
    """Schema for creating a new user."""
    password: str = Field(..., min_length=8, max_length=128)


class UserUpdate(BaseModel):
    """Schema for updating user profile (employee-editable fields only)."""
    full_name: str = Field(..., min_length=1, max_length=100)


class UserPasswordChange(BaseModel):
    """Schema for changing password."""
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)


class UserRoleUpdate(BaseModel):
    """Schema for updating a user's role (admin only)."""
    role: str = Field(..., pattern="^(ADMIN|EMPLOYEE)$")


class UserResponse(BaseModel):
    """Schema for user response (excludes hashed_password)."""
    id: int
    full_name: str
    email: str
    role: str
    is_active: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    """Schema for token response."""
    access_token: str
    token_type: str = "bearer"


class MessageResponse(BaseModel):
    """Schema for simple message responses."""
    message: str


# ============================================================================
# Phase 3: LiveKit Video Conferencing Schemas
# ============================================================================

class MeetingBase(BaseModel):
    """Base meeting schema with common fields."""
    title: str = Field(..., min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=1000)
    scheduled_start: datetime | None = None
    scheduled_end: datetime | None = None


class MeetingCreate(MeetingBase):
    """Schema for creating a new meeting."""
    pass


class MeetingUpdate(BaseModel):
    """Schema for updating a meeting."""
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=1000)
    scheduled_start: datetime | None = None
    scheduled_end: datetime | None = None
    status: str | None = Field(default=None, pattern="^(scheduled|active|ended|cancelled)$")


class MeetingResponse(MeetingBase):
    """Schema for meeting response."""
    id: int
    room_name: str
    created_by: int
    status: str
    is_recording: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class MeetingParticipantResponse(BaseModel):
    """Schema for meeting participant response."""
    id: int
    meeting_id: int
    user_id: int
    joined_at: datetime | None
    left_at: datetime | None
    is_host: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class LiveKitTokenRequest(BaseModel):
    """Schema for requesting a LiveKit participant token."""
    meeting_id: int
    participant_name: str | None = None


class LiveKitTokenResponse(BaseModel):
    """Schema for LiveKit token response."""
    token: str
    room_name: str
    participant_identity: str


# ============================================================================
# Phase 4: Team Chat Schemas
# ============================================================================

class ConversationBase(BaseModel):
    """Base conversation schema."""
    name: str | None = Field(default=None, max_length=200)
    is_group: bool = False


class ConversationCreate(ConversationBase):
    """Schema for creating a conversation."""
    participant_ids: list[int] = Field(..., min_length=1)


class ConversationResponse(ConversationBase):
    """Schema for conversation response."""
    id: int
    created_by: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class ConversationParticipantResponse(BaseModel):
    """Schema for conversation participant response."""
    id: int
    conversation_id: int
    user_id: int
    unread_count: int
    last_read_at: datetime | None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class MessageBase(BaseModel):
    """Base message schema."""
    content: str = Field(..., min_length=1, max_length=4000)
    message_type: str = Field(default="text", pattern="^(text|system|file)$")


class MessageCreate(MessageBase):
    """Schema for creating a message."""
    conversation_id: int


class MessageResponse(MessageBase):
    """Schema for message response."""
    id: int
    conversation_id: int
    sender_id: int
    edited_at: datetime | None
    is_deleted: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True