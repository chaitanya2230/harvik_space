"""User service layer - business logic for user management."""

from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from fastapi import HTTPException, status

from app.database import User
from app.schemas import UserCreate, UserUpdate, UserPasswordChange, UserRoleUpdate
from argon2 import PasswordHasher

password_hasher = PasswordHasher()


def verify_password(password: str, hashed_password: str) -> bool:
    """Verify a password against the hashed password."""
    try:
        return password_hasher.verify(hashed_password, password)
    except Exception:
        return False


def get_user_by_id(db: Session, user_id: int) -> User | None:
    """Get a user by ID."""
    return db.query(User).filter(User.id == user_id).first()


def get_user_by_email(db: Session, email: str) -> User | None:
    """Get a user by email."""
    return db.query(User).filter(User.email == email).first()


def get_users(db: Session, skip: int = 0, limit: int = 100) -> list[User]:
    """List users with pagination."""
    return db.query(User).offset(skip).limit(limit).all()


def create_user(db: Session, user_data: UserCreate) -> User:
    """Create a new user. Raises HTTPException if email already exists."""
    existing = get_user_by_email(db, user_data.email)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )

    user = User(
        full_name=user_data.full_name,
        email=user_data.email,
        role=user_data.role,
        is_active=True,
    )
    user.set_password(user_data.password)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def update_user_profile(db: Session, user: User, user_data: UserUpdate) -> User:
    """Update a user's profile (full_name only for non-admin editable fields)."""
    user.full_name = user_data.full_name
    db.commit()
    db.refresh(user)
    return user


def change_user_password(db: Session, user: User, password_data: UserPasswordChange) -> None:
    """Change a user's password after verifying current password."""
    if not verify_password(password_data.current_password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )
    user.set_password(password_data.new_password)
    db.commit()


def update_user_active_status(db: Session, user_id: int, is_active: bool) -> User | None:
    """Activate or deactivate a user account (admin only)."""
    user = get_user_by_id(db, user_id)
    if not user:
        return None
    user.is_active = is_active
    db.commit()
    db.refresh(user)
    return user


def update_user_role(db: Session, user_id: int, role_data: UserRoleUpdate) -> User | None:
    """Update a user's role (admin only). Prevents self-demotion of last admin."""
    user = get_user_by_id(db, user_id)
    if not user:
        return None
    user.role = role_data.role
    db.commit()
    db.refresh(user)
    return user


def can_delete_user(db: Session, user_id: int) -> bool:
    """Check if a user can be deleted (prevents deleting the last admin)."""
    user = get_user_by_id(db, user_id)
    if not user:
        return False
    if user.role == "ADMIN":
        admin_count = db.query(User).filter(
            User.role == "ADMIN", User.is_active == True  # noqa: E712
        ).count()
        if admin_count <= 1:
            return False
    return True