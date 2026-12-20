"""Notification service layer - business logic for in-app notifications."""

from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.database import Notification, User
from app.websocket import manager


def create_notification(
    db: Session,
    user_id: int,
    type: str,
    title: str,
    content: str | None = None,
    related_entity_type: str | None = None,
    related_entity_id: int | None = None,
) -> Notification:
    """Create a new in-app notification and dispatch via WebSocket if connected."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    notification = Notification(
        user_id=user_id,
        type=type,
        title=title,
        content=content,
        related_entity_type=related_entity_type,
        related_entity_id=related_entity_id,
        is_read=False,
    )
    db.add(notification)
    db.commit()
    db.refresh(notification)

    payload = {
        "event": "notification",
        "id": notification.id,
        "type": notification.type,
        "title": notification.title,
        "content": notification.content,
        "is_read": notification.is_read,
        "related_entity_type": notification.related_entity_type,
        "related_entity_id": notification.related_entity_id,
        "created_at": notification.created_at.isoformat() if notification.created_at else None,
    }
    manager.dispatch_from_sync(
        {
            "kind": "personal",
            "target_user_id": user_id,
            "payload": payload,
        }
    )
    return notification


def get_notification(db: Session, notification_id: int) -> Notification | None:
    """Get a notification by ID."""
    return db.query(Notification).filter(Notification.id == notification_id).first()


def list_notifications_for_user(
    db: Session,
    user_id: int,
    skip: int = 0,
    limit: int = 100,
    unread_only: bool = False,
) -> list[Notification]:
    """List notifications for a user ordered newest first."""
    query = db.query(Notification).filter(Notification.user_id == user_id)
    if unread_only:
        query = query.filter(Notification.is_read == False)  # noqa: E712
    return (
        query.order_by(Notification.created_at.desc(), Notification.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


def mark_notification_as_read(
    db: Session,
    notification_id: int,
    user_id: int,
) -> Notification:
    """Mark a notification as read (recipient only)."""
    notification = get_notification(db, notification_id)
    if not notification:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found",
        )

    if notification.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to modify this notification",
        )

    if not notification.is_read:
        notification.is_read = True
        notification.read_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(notification)

    return notification


def mark_all_as_read(db: Session, user_id: int) -> int:
    """Mark all unread notifications as read for a user."""
    updated = (
        db.query(Notification)
        .filter(Notification.user_id == user_id)
        .filter(Notification.is_read == False)  # noqa: E712
        .update(
            {
                Notification.is_read: True,
                Notification.read_at: datetime.now(timezone.utc),
            },
            synchronize_session=False,
        )
    )
    db.commit()
    return updated


def get_unread_count(db: Session, user_id: int) -> int:
    """Get the count of unread notifications for a user."""
    return (
        db.query(Notification)
        .filter(Notification.user_id == user_id)
        .filter(Notification.is_read == False)  # noqa: E712
        .count()
    )
