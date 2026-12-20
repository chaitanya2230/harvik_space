"""Audit log and administration stats routes (Phase 6)."""

from typing import List

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth import get_current_admin_user, get_db
from app.database import Conversation, FileAttachment, Meeting, Message, User
from app.livekit import check_livekit_health
from app.redis_client import get_redis_client
from app.schemas import AdminStatsResponse, AuditLogCreate, AuditLogResponse
from app.services import audit_service

router = APIRouter(tags=["administration"])


@router.get("/api/audit", response_model=List[AuditLogResponse])
def list_audit_logs(
    current_user: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    actor_id: int | None = None,
    action: str | None = None,
):
    """List audit log entries. Only ADMIN users can view audit logs."""
    return audit_service.get_audit_logs(
        db, skip=skip, limit=limit, actor_id=actor_id, action=action
    )


@router.post("/api/audit", response_model=AuditLogResponse, status_code=201)
def create_audit_log(
    request: Request,
    audit_data: AuditLogCreate,
    current_user: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Create an audit log entry. Only ADMIN users can create directly."""
    client_ip = request.client.host if request.client else "unknown"
    return audit_service.create_audit_log(
        db,
        actor_id=current_user.id,
        action=audit_data.action,
        target_type=audit_data.target_type,
        target_id=audit_data.target_id,
        details=audit_data.details,
        ip_address=client_ip,
    )


@router.get("/api/admin/stats", response_model=AdminStatsResponse)
async def get_admin_stats(
    current_user: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Return platform usage counts and dependency health for Admin Dashboard."""
    total_users = db.query(User).count()
    active_users = db.query(User).filter(User.is_active == True).count()  # noqa: E712
    total_meetings = db.query(Meeting).count()
    active_meetings = db.query(Meeting).filter(Meeting.status == "active").count()
    total_conversations = db.query(Conversation).count()
    total_messages = db.query(Message).filter(Message.is_deleted == False).count()  # noqa: E712
    total_files = db.query(FileAttachment).count()

    db_status = "healthy"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "unhealthy"

    redis_status = "healthy" if get_redis_client() is not None else "unavailable"
    livekit_status = await check_livekit_health()

    return AdminStatsResponse(
        total_users=total_users,
        active_users=active_users,
        total_meetings=total_meetings,
        active_meetings=active_meetings,
        total_conversations=total_conversations,
        total_messages=total_messages,
        total_files=total_files,
        database_status=db_status,
        redis_status=redis_status,
        livekit_status=livekit_status,
    )
