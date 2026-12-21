"""User service layer - business logic for user management."""

from argon2 import PasswordHasher
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.database import User
from app.schemas import UserCreate, UserPasswordChange, UserRoleUpdate, UserUpdate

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
    """Get a user by email (case-insensitive normalized)."""
    normalized = email.strip().lower()
    return db.query(User).filter(User.email == normalized).first()


def get_users(db: Session, skip: int = 0, limit: int = 100) -> list[User]:
    """List users with pagination."""
    return db.query(User).order_by(User.id.asc()).offset(skip).limit(limit).all()


def search_active_directory(
    db: Session,
    query_str: str | None = None,
    skip: int = 0,
    limit: int = 50,
) -> list[User]:
    """Return active employees for authenticated directory lookup (chat/invite)."""
    query = db.query(User).filter(User.is_active == True)  # noqa: E712
    if query_str and query_str.strip():
        escaped = (
            query_str.strip()
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_")
        )
        pattern = f"%{escaped}%"
        query = query.filter(
            (User.full_name.ilike(pattern, escape="\\"))
            | (User.email.ilike(pattern, escape="\\"))
        )
    return query.order_by(User.full_name.asc()).offset(skip).limit(limit).all()


def create_user(db: Session, user_data: UserCreate) -> User:
    """Create a new user. Raises HTTPException if email already exists."""
    normalized_email = str(user_data.email).strip().lower()
    existing = get_user_by_email(db, normalized_email)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )

    user = User(
        full_name=user_data.full_name.strip(),
        email=normalized_email,
        role=user_data.role,
        is_active=user_data.is_active,
    )
    user.set_password(user_data.password)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def update_user_profile(db: Session, user: User, user_data: UserUpdate) -> User:
    """Update a user's profile (full_name only for non-admin editable fields)."""
    if user not in db:
        user = db.merge(user)
    user.full_name = user_data.full_name.strip()
    db.commit()
    db.refresh(user)
    return user


def change_user_password(db: Session, user: User, password_data: UserPasswordChange) -> None:
    """Change a user's password after verifying current password."""
    if user not in db:
        user = db.merge(user)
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
    """Update a user's role (admin only)."""
    user = get_user_by_id(db, user_id)
    if not user:
        return None
    user.role = role_data.role
    db.commit()
    db.refresh(user)
    return user


def can_delete_user(db: Session, user_id: int) -> bool:
    """Check if a user can be deleted (prevents deleting the last active admin)."""
    user = get_user_by_id(db, user_id)
    if not user:
        return False
    if user.role == "ADMIN" and user.is_active:
        admin_count = (
            db.query(User)
            .filter(User.role == "ADMIN", User.is_active == True)  # noqa: E712
            .count()
        )
        if admin_count <= 1:
            return False
    return True


def delete_user(db: Session, user_id: int) -> bool:
    """Delete a user record after authorization and last-admin validation."""
    user = get_user_by_id(db, user_id)
    if not user:
        return False
    db.delete(user)
    db.commit()
    return True
