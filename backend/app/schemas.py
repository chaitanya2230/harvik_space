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