"""Notification routes (Phase 5)."""

from typing import List

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.auth import get_current_active_user, get_db
from app.schemas import NotificationResponse
from app.services import notification_service

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("", response_model=List[NotificationResponse])
def list_notifications(
    current_user = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    unread_only: bool = False,
):
    """List notifications for the current user."""
    notifications = notification_service.list_notifications_for_user(
        db, user_id=current_user.id, skip=skip, limit=limit, unread_only=unread_only
    )
    return notifications


@router.get("/unread-count", response_model=dict)
def get_unread_count(
    current_user = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Get the count of unread notifications for the current user."""
    count = notification_service.get_unread_count(db, user_id=current_user.id)
    return {"unread_count": count}


@router.post("/{notification_id}/read", response_model=NotificationResponse)
def mark_notification_as_read(
    notification_id: int,
    current_user = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Mark a notification as read."""
    notification = notification_service.mark_notification_as_read(
        db, notification_id=notification_id, user_id=current_user.id
    )
    return notification


@router.post("/read-all", response_model=dict)
def mark_all_notifications_as_read(
    current_user = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Mark all unread notifications as read for the current user."""
    count = notification_service.mark_all_as_read(db, user_id=current_user.id)
    return {"marked_read": count}
