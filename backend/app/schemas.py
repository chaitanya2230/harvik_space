"""Pydantic schemas for request/response validation."""

from datetime import datetime
from typing import Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


def _require_non_blank(value: str, field_name: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_name} cannot be blank")
    return cleaned


def _validate_iana_timezone(value: str) -> str:
    cleaned = _require_non_blank(value, "timezone_name")
    try:
        ZoneInfo(cleaned)
    except (ZoneInfoNotFoundError, KeyError, ValueError):
        raise ValueError(f"Invalid IANA timezone: {cleaned}")
    return cleaned


class UserBase(BaseModel):
    """Base user schema with common fields."""

    full_name: str = Field(..., min_length=1, max_length=100)
    email: EmailStr
    role: str = Field(default="EMPLOYEE", pattern="^(ADMIN|EMPLOYEE)$")
    is_active: bool = True

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, v: str) -> str:
        return _require_non_blank(v, "full_name")


class UserCreate(UserBase):
    """Schema for creating a new user."""

    password: str = Field(..., min_length=8, max_length=128)


class UserUpdate(BaseModel):
    """Schema for updating user profile (employee-editable fields only)."""

    full_name: str = Field(..., min_length=1, max_length=100)

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, v: str) -> str:
        return _require_non_blank(v, "full_name")


class UserPasswordChange(BaseModel):
    """Schema for changing password."""

    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)


class UserRoleUpdate(BaseModel):
    """Schema for updating a user's role (admin only)."""

    role: str = Field(..., pattern="^(ADMIN|EMPLOYEE)$")


class UserResponse(BaseModel):
    """Schema for user response (excludes hashed_password)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    role: str
    is_active: bool
    created_at: datetime
    updated_at: datetime


class UserDirectoryEntry(BaseModel):
    """Minimal active employee directory entry for chat/meeting invitations."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str


class SimpleMessageResponse(BaseModel):
    """Schema for simple status message responses."""

    message: str


class WsTicketResponse(BaseModel):
    """Schema for short-lived single-use WebSocket ticket response."""

    ticket: str
    expires_in: int = 30


# ============================================================================
# Phase 3: LiveKit Video Conferencing Schemas
# ============================================================================


class MeetingBase(BaseModel):
    """Base meeting schema with common fields."""

    title: str = Field(..., min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=1000)
    scheduled_start: datetime | None = None
    scheduled_end: datetime | None = None
    timezone_name: str = Field(default="UTC", min_length=1, max_length=64)

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str) -> str:
        return _require_non_blank(v, "title")

    @field_validator("timezone_name")
    @classmethod
    def validate_timezone_name(cls, v: str) -> str:
        return _validate_iana_timezone(v)

    @model_validator(mode="after")
    def validate_schedule_window(self) -> "MeetingBase":
        if self.scheduled_start and self.scheduled_end:
            if self.scheduled_end <= self.scheduled_start:
                raise ValueError("scheduled_end must be after scheduled_start")
        return self


class MeetingCreate(MeetingBase):
    """Schema for creating a new meeting."""

    participant_ids: list[int] = Field(default_factory=list)


class MeetingUpdate(BaseModel):
    """Schema for updating a meeting."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=1000)
    scheduled_start: datetime | None = None
    scheduled_end: datetime | None = None
    timezone_name: str | None = Field(default=None, min_length=1, max_length=64)
    status: str | None = Field(default=None, pattern="^(scheduled|active|ended|cancelled)$")

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return _require_non_blank(v, "title")

    @field_validator("timezone_name")
    @classmethod
    def validate_timezone_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return _validate_iana_timezone(v)

    @model_validator(mode="after")
    def validate_schedule_window(self) -> "MeetingUpdate":
        if self.scheduled_start and self.scheduled_end:
            if self.scheduled_end <= self.scheduled_start:
                raise ValueError("scheduled_end must be after scheduled_start")
        return self


class MeetingResponse(BaseModel):
    """Schema for meeting response."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str | None = None
    room_name: str
    created_by: int
    scheduled_start: datetime | None = None
    scheduled_end: datetime | None = None
    timezone_name: str = "UTC"
    status: str
    is_recording: bool
    created_at: datetime
    updated_at: datetime


class MeetingParticipantResponse(BaseModel):
    """Schema for meeting participant response."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    meeting_id: int
    user_id: int
    full_name: str | None = None
    email: str | None = None
    joined_at: datetime | None = None
    left_at: datetime | None = None
    is_host: bool
    created_at: datetime
    updated_at: datetime


class MeetingParticipantAdd(BaseModel):
    """Schema for adding a participant to a meeting."""

    user_id: int


class LiveKitTokenRequest(BaseModel):
    """Schema for requesting a LiveKit participant token."""

    meeting_id: int
    participant_name: str | None = Field(default=None, max_length=100)


class LiveKitTokenResponse(BaseModel):
    """Schema for LiveKit token response."""

    token: str
    room_name: str
    participant_identity: str
    livekit_url: str
    is_host: bool = False


class MuteParticipantRequest(BaseModel):
    """Schema for host mute request."""

    muted: bool = True


# ============================================================================
# Phase 4: Team Chat Schemas
# ============================================================================


class ConversationBase(BaseModel):
    """Base conversation schema."""

    name: str | None = Field(default=None, max_length=200)
    is_group: bool = False

    @field_validator("name")
    @classmethod
    def normalize_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return v.strip() or None


class ConversationCreate(ConversationBase):
    """Schema for creating a conversation."""

    participant_ids: list[int] = Field(..., min_length=1)


class ConversationParticipantResponse(BaseModel):
    """Schema for conversation participant response."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    conversation_id: int
    user_id: int
    full_name: str | None = None
    email: str | None = None
    unread_count: int
    last_read_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class ConversationResponse(ConversationBase):
    """Schema for conversation response."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    created_by: int
    unread_count: int = 0
    participants: list[UserDirectoryEntry] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class MessageBase(BaseModel):
    """Base message schema."""

    content: str = Field(..., min_length=1, max_length=4000)
    message_type: str = Field(default="text", pattern="^(text|system|file)$")

    @field_validator("content")
    @classmethod
    def validate_content(cls, v: str) -> str:
        return _require_non_blank(v, "content")


class MessageCreate(MessageBase):
    """Schema for creating a message."""

    conversation_id: int


class MessageUpdate(BaseModel):
    """Schema for editing a message."""

    content: str = Field(..., min_length=1, max_length=4000)

    @field_validator("content")
    @classmethod
    def validate_content(cls, v: str) -> str:
        return _require_non_blank(v, "content")


class MessageResponse(MessageBase):
    """Schema for message response."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    conversation_id: int
    sender_id: int
    sender_name: str | None = None
    edited_at: datetime | None = None
    is_deleted: bool
    created_at: datetime
    updated_at: datetime


# ============================================================================
# Phase 5: Meeting Invitations, Notifications & File Attachments
# ============================================================================


class MeetingInvitationBase(BaseModel):
    """Base meeting invitation schema."""

    meeting_id: int
    invitee_id: int


class MeetingInvitationCreate(MeetingInvitationBase):
    """Schema for creating a meeting invitation."""

    pass


class InvitationMeetingSummary(BaseModel):
    """Minimal meeting summary embedded in invitation responses."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    room_name: str
    status: str
    scheduled_start: datetime | None = None


class MeetingInvitationResponse(MeetingInvitationBase):
    """Schema for meeting invitation response."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    inviter_id: int
    status: str
    responded_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    inviter: Optional[UserDirectoryEntry] = None
    invitee: Optional[UserDirectoryEntry] = None
    meeting: Optional[InvitationMeetingSummary] = None


class InvitationAction(BaseModel):
    """Schema for accepting or declining an invitation."""

    action: str = Field(..., pattern="^(accept|decline)$")


class NotificationBase(BaseModel):
    """Base notification schema."""

    user_id: int
    type: str
    title: str = Field(..., min_length=1, max_length=200)
    content: str | None = Field(default=None, max_length=1000)
    related_entity_type: str | None = Field(default=None, max_length=50)
    related_entity_id: int | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str) -> str:
        return _require_non_blank(v, "title")


class NotificationCreate(NotificationBase):
    """Schema for creating a notification."""

    pass


class NotificationResponse(NotificationBase):
    """Schema for notification response."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    is_read: bool
    read_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class FileAttachmentBase(BaseModel):
    """Base file attachment schema."""

    conversation_id: int | None = None
    meeting_id: int | None = None


class FileAttachmentResponse(FileAttachmentBase):
    """Schema for file attachment response (excludes internal storage paths)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    uploader_id: int
    original_filename: str
    file_size: int
    mime_type: str
    created_at: datetime
    updated_at: datetime


class FileUploadResponse(BaseModel):
    """Schema for file upload response."""

    id: int
    original_filename: str
    file_size: int
    mime_type: str
    download_url: str
    created_at: datetime


# ============================================================================
# Phase 6: Audit Log & Admin Stats Schemas
# ============================================================================


class AuditLogBase(BaseModel):
    """Base audit log schema."""

    actor_id: int | None = None
    action: str
    target_type: str | None = None
    target_id: int | None = None
    details: str | None = None
    ip_address: str | None = None


class AuditLogCreate(AuditLogBase):
    """Schema for creating an audit log entry."""

    pass


class AuditLogResponse(AuditLogBase):
    """Schema for audit log response."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime


class AdminStatsResponse(BaseModel):
    """Schema for admin dashboard overview metrics."""

    total_users: int
    active_users: int
    total_meetings: int
    active_meetings: int
    total_conversations: int
    total_messages: int
    total_files: int
    database_status: str
    redis_status: str
    livekit_status: str = "unknown"
