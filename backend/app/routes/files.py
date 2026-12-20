"""File attachment routes (Phase 5)."""

import io
from typing import List
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.auth import get_current_active_user, get_db
from app.config import settings
from app.database import User
from app.redis_client import check_rate_limit
from app.schemas import FileAttachmentResponse, FileUploadResponse
from app.services import file_service

router = APIRouter(prefix="/api/files", tags=["files"])


@router.post("/upload", response_model=FileUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_file(
    request: Request,
    file: UploadFile = File(...),
    conversation_id: int | None = Form(None),
    meeting_id: int | None = Form(None),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Upload a file attachment after rate-limit, size, extension, magic-byte, and auth checks."""
    client_ip = request.client.host if request.client else "unknown"
    if not check_rate_limit(
        "file_upload",
        f"{current_user.id}:{client_ip}",
        settings.rate_limit_upload_max,
        settings.rate_limit_upload_window,
    ):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many file uploads. Please wait and try again.",
        )

    attachment = await file_service.create_file_attachment(
        db,
        file=file,
        uploader_id=current_user.id,
        conversation_id=conversation_id,
        meeting_id=meeting_id,
    )
    return FileUploadResponse(
        id=attachment.id,
        original_filename=attachment.original_filename,
        file_size=attachment.file_size,
        mime_type=attachment.mime_type,
        download_url=f"/api/files/{attachment.id}/download",
        created_at=attachment.created_at,
    )


@router.get("", response_model=List[FileAttachmentResponse])
def list_files(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=200),
):
    """List file attachments uploaded by the current user."""
    return file_service.list_file_attachments(db, user_id=current_user.id, skip=skip, limit=limit)


@router.get("/conversation/{conversation_id}", response_model=List[FileAttachmentResponse])
def list_files_for_conversation(
    conversation_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=200),
):
    """List file attachments for a conversation (member only)."""
    return file_service.list_files_for_conversation(
        db,
        conversation_id=conversation_id,
        user_id=current_user.id,
        skip=skip,
        limit=limit,
    )


@router.get("/meeting/{meeting_id}", response_model=List[FileAttachmentResponse])
def list_files_for_meeting(
    meeting_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=200),
):
    """List file attachments for a meeting (participant only)."""
    return file_service.list_files_for_meeting(
        db,
        meeting_id=meeting_id,
        user_id=current_user.id,
        skip=skip,
        limit=limit,
    )


@router.get("/{attachment_id}/download")
async def download_file(
    attachment_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Download a file attachment (uploader or resource member only)."""
    file_data, original_filename, mime_type = await file_service.download_file_attachment(
        db, attachment_id=attachment_id, user_id=current_user.id
    )
    ascii_fallback = original_filename.encode("ascii", "ignore").decode("ascii") or "download"
    ascii_fallback = ascii_fallback.replace('"', "_").replace("\\", "_")
    encoded_name = quote(original_filename)
    return StreamingResponse(
        io.BytesIO(file_data),
        media_type=mime_type,
        headers={
            "Content-Disposition": (
                f'attachment; filename="{ascii_fallback}"; filename*=UTF-8\'\'{encoded_name}'
            ),
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete("/{attachment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_file(
    attachment_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Delete a file attachment (uploader only)."""
    await file_service.delete_file_attachment(
        db, attachment_id=attachment_id, user_id=current_user.id
    )
    return None
