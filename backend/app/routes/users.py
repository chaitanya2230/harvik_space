"""User management routes with role-based authorization and audit logging."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.auth import get_current_active_user, get_current_admin_user, get_db
from app.database import User
from app.redis_client import revoke_user_tokens
from app.schemas import (
    SimpleMessageResponse,
    UserCreate,
    UserDirectoryEntry,
    UserResponse,
    UserRoleUpdate,
)
from app.services import audit_service, user_service
from app.websocket import manager

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("/directory", response_model=List[UserDirectoryEntry])
def list_directory(
    q: str | None = None,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=200, ge=1, le=500),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Search active employees for starting chats or inviting to meetings."""
    return user_service.search_active_directory(db, query_str=q, skip=skip, limit=limit)


@router.get("", response_model=List[UserResponse])
def list_users(
    current_user: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
):
    """List all users. Admin only."""
    return user_service.get_users(db, skip=skip, limit=limit)


@router.post("", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    request: Request,
    user_data: UserCreate,
    current_user: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Create a new user account. Admin only."""
    if user_data.role == "ADMIN" and current_user.role != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can create administrator accounts",
        )
    created = user_service.create_user(db, user_data)
    client_ip = request.client.host if request.client else "unknown"
    audit_service.create_audit_log(
        db,
        actor_id=current_user.id,
        action="create_user",
        target_type="user",
        target_id=created.id,
        details=f"Created user {created.email} with role {created.role}",
        ip_address=client_ip,
    )
    return created


@router.get("/{user_id}", response_model=UserResponse)
def get_user(
    user_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Get a user by ID. Users can view their own profile; admins can view any."""
    user = user_service.get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    if current_user.role != "ADMIN" and current_user.id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to view this user",
        )
    return user


@router.patch("/{user_id}/active", response_model=UserResponse)
def toggle_user_active(
    request: Request,
    user_id: int,
    is_active: bool,
    current_user: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Activate or deactivate a user account. Admin only."""
    if current_user.id == user_id and not is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot deactivate your own account",
        )
    user = user_service.update_user_active_status(db, user_id, is_active)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    if not is_active:
        revoke_user_tokens(user_id)
        manager.dispatch_revocation(user_id)
    client_ip = request.client.host if request.client else "unknown"
    audit_service.create_audit_log(
        db,
        actor_id=current_user.id,
        action="toggle_active",
        target_type="user",
        target_id=user.id,
        details=f"Set is_active={is_active} for {user.email}",
        ip_address=client_ip,
    )
    return user


@router.put("/{user_id}/role", response_model=UserResponse)
def update_user_role(
    request: Request,
    user_id: int,
    role_data: UserRoleUpdate,
    current_user: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Update a user's role. Admin only."""
    if current_user.id == user_id and role_data.role != "ADMIN":
        admin_count = (
            db.query(User)
            .filter(User.role == "ADMIN", User.is_active == True)  # noqa: E712
            .count()
        )
        if admin_count <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot demote the last active administrator",
            )
    user = user_service.update_user_role(db, user_id, role_data)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    revoke_user_tokens(user_id)
    manager.dispatch_revocation(user_id)
    client_ip = request.client.host if request.client else "unknown"
    audit_service.create_audit_log(
        db,
        actor_id=current_user.id,
        action="update_role",
        target_type="user",
        target_id=user.id,
        details=f"Updated role to {role_data.role} for {user.email}",
        ip_address=client_ip,
    )
    return user


@router.delete("/{user_id}", response_model=SimpleMessageResponse)
def delete_user(
    request: Request,
    user_id: int,
    current_user: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Delete a user account. Admin only; protects self and last active admin."""
    if current_user.id == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete your own account",
        )
    target = user_service.get_user_by_id(db, user_id)
    if not target:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    if not user_service.can_delete_user(db, user_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete the last active administrator",
        )

    target_email = target.email
    user_service.delete_user(db, user_id)
    revoke_user_tokens(user_id)
    manager.dispatch_revocation(user_id)
    client_ip = request.client.host if request.client else "unknown"
    audit_service.create_audit_log(
        db,
        actor_id=current_user.id,
        action="delete_user",
        target_type="user",
        target_id=user_id,
        details=f"Deleted user {target_email}",
        ip_address=client_ip,
    )
    return SimpleMessageResponse(message="User deleted successfully")
