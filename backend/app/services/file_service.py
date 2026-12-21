"""File service layer - business logic for secure file attachments."""

import asyncio
import os
import re
import uuid
from typing import Tuple

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database import Conversation, ConversationParticipant, FileAttachment, Meeting, MeetingParticipant
from app.storage import storage

try:
    import magic

    HAS_MAGIC = True
except ImportError:
    HAS_MAGIC = False

_EXECUTABLE_SIGNATURES = (
    b"MZ",  # PE/DOS executable
    b"\x7fELF",  # ELF binary
    b"\xca\xfe\xba\xbe",  # Mach-O / Java class
    b"\xfe\xed\xfa\xce",  # Mach-O
    b"\xfe\xed\xfa\xcf",  # Mach-O 64
    b"\xcf\xfa\xed\xfe",  # Mach-O little-endian
    b"#!",  # Script shebang
)

_EXPECTED_MIMES = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xls": "application/vnd.ms-excel",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".txt": "text/plain",
    ".csv": "text/csv",
}


def sanitize_filename(filename: str | None) -> str:
    """Strip paths, control characters, and unsafe header characters from filenames."""
    raw = (filename or "upload").replace("\\", "/")
    base = os.path.basename(raw)
    cleaned = re.sub(r'[\x00-\x1f\x7f"<>|?*:]', "_", base).strip()
    if not cleaned or cleaned in (".", ".."):
        return "upload"
    return cleaned[:200]


def _verify_magic_bytes(ext: str, content: bytes) -> str:
    """Verify actual file bytes match expected format for extension; return canonical MIME."""
    for sig in _EXECUTABLE_SIGNATURES:
        if content.startswith(sig):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Executable or script content is not allowed",
            )

    if ext == ".pdf":
        if not content.lstrip().startswith(b"%PDF-"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File content does not match PDF signature",
            )
        return "application/pdf"

    if ext == ".png":
        if not content.startswith(b"\x89PNG\r\n\x1a\n"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File content does not match PNG signature",
            )
        return "image/png"

    if ext in (".jpg", ".jpeg"):
        if not content.startswith(b"\xff\xd8\xff"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File content does not match JPEG signature",
            )
        return "image/jpeg"

    if ext in (".docx", ".xlsx"):
        if not (content.startswith(b"PK\x03\x04") or content.startswith(b"PK\x05\x06")):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File content does not match {ext} archive signature",
            )
        return _EXPECTED_MIMES[ext]

    if ext in (".doc", ".xls"):
        if not content.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File content does not match {ext} compound document signature",
            )
        return _EXPECTED_MIMES[ext]

    if ext in (".txt", ".csv"):
        if b"\x00" in content:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Binary content is not allowed in text/CSV files",
            )
        try:
            content.decode("utf-8")
        except UnicodeDecodeError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Text/CSV files must be valid UTF-8",
            )
        return _EXPECTED_MIMES[ext]

    # Fallback if custom extensions are configured
    if HAS_MAGIC:
        detected = magic.from_buffer(content, mime=True)
        expected = _EXPECTED_MIMES.get(ext)
        if expected and detected != expected:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File content type '{detected}' does not match extension '{ext}'",
            )
        return detected
    return _EXPECTED_MIMES.get(ext, "application/octet-stream")


def validate_file(file: UploadFile) -> tuple[str, bytes, str]:
    """Validate uploaded file size, extension, and actual magic bytes.

    Returns:
        Tuple of (sanitized_original_filename, content_bytes, verified_mime_type).
    """
    file.file.seek(0, 2)
    file_size = file.file.tell()
    file.file.seek(0)

    max_size_bytes = settings.max_file_size_mb * 1024 * 1024
    if file_size > max_size_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File size exceeds maximum of {settings.max_file_size_mb} MB",
        )

    if file_size == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Empty file not allowed",
        )

    safe_name = sanitize_filename(file.filename)
    _, ext = os.path.splitext(safe_name)
    ext = ext.lower()
    allowed_extensions = settings.allowed_extensions_list

    if ext not in allowed_extensions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File type '{ext}' not allowed. Allowed types: {', '.join(allowed_extensions)}",
        )

    content = file.file.read()
    file.file.seek(0)

    if len(content) > max_size_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File size exceeds maximum of {settings.max_file_size_mb} MB",
        )

    verified_mime = _verify_magic_bytes(ext, content)
    return safe_name, content, verified_mime


def generate_stored_filename(original_filename: str) -> str:
    """Generate a unique UUID4 stored filename with sanitized lowercase extension."""
    _, ext = os.path.splitext(sanitize_filename(original_filename))
    return f"{uuid.uuid4()}{ext.lower()}"


def validate_resource_access(
    db: Session,
    user_id: int,
    conversation_id: int | None = None,
    meeting_id: int | None = None,
) -> None:
    """Validate that the file belongs to exactly one authorized conversation or meeting."""
    if conversation_id is None and meeting_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File upload must be associated with a conversation or meeting",
        )
    if conversation_id is not None and meeting_id is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File upload cannot be associated with both a conversation and a meeting",
        )

    if conversation_id is not None:
        conversation = (
            db.query(Conversation).filter(Conversation.id == conversation_id).first()
        )
        if not conversation:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found",
            )
        participant = (
            db.query(ConversationParticipant)
            .filter(
                ConversationParticipant.conversation_id == conversation_id,
                ConversationParticipant.user_id == user_id,
            )
            .first()
        )
        if not participant:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not a member of this conversation",
            )

    if meeting_id is not None:
        meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
        if not meeting:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Meeting not found",
            )
        if meeting.created_by != user_id:
            meeting_participant = (
                db.query(MeetingParticipant)
                .filter(
                    MeetingParticipant.meeting_id == meeting_id,
                    MeetingParticipant.user_id == user_id,
                )
                .first()
            )
            if not meeting_participant:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Not a participant of this meeting",
                )


async def create_file_attachment(
    db: Session,
    file: UploadFile,
    uploader_id: int,
    conversation_id: int | None = None,
    meeting_id: int | None = None,
) -> FileAttachment:
    """Validate authorization, file content, store bytes, and record metadata."""
    validate_resource_access(db, uploader_id, conversation_id, meeting_id)
    safe_name, content, mime_type = await asyncio.to_thread(validate_file, file)

    stored_filename = generate_stored_filename(safe_name)
    storage_path = await storage.upload_file(
        file_data=content,
        stored_filename=stored_filename,
        mime_type=mime_type,
    )

    attachment = FileAttachment(
        uploader_id=uploader_id,
        conversation_id=conversation_id,
        meeting_id=meeting_id,
        original_filename=safe_name,
        stored_filename=stored_filename,
        file_path=storage_path,
        file_size=len(content),
        mime_type=mime_type,
    )
    try:
        db.add(attachment)
        db.commit()
        db.refresh(attachment)
        return attachment
    except Exception:
        db.rollback()
        try:
            await storage.delete_file(stored_filename)
        except Exception:
            pass
        raise


def get_file_attachment(db: Session, attachment_id: int) -> FileAttachment | None:
    """Get a file attachment by ID."""
    return db.query(FileAttachment).filter(FileAttachment.id == attachment_id).first()


def list_file_attachments(
    db: Session,
    user_id: int,
    skip: int = 0,
    limit: int = 100,
) -> list[FileAttachment]:
    """List file attachments uploaded by a user."""
    return (
        db.query(FileAttachment)
        .filter(FileAttachment.uploader_id == user_id)
        .order_by(FileAttachment.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


def list_files_for_conversation(
    db: Session,
    conversation_id: int,
    user_id: int,
    skip: int = 0,
    limit: int = 100,
) -> list[FileAttachment]:
    """List file attachments for a conversation (members only)."""
    validate_resource_access(db, user_id, conversation_id=conversation_id)
    return (
        db.query(FileAttachment)
        .filter(FileAttachment.conversation_id == conversation_id)
        .order_by(FileAttachment.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


def list_files_for_meeting(
    db: Session,
    meeting_id: int,
    user_id: int,
    skip: int = 0,
    limit: int = 100,
) -> list[FileAttachment]:
    """List file attachments for a meeting (participants only)."""
    validate_resource_access(db, user_id, meeting_id=meeting_id)
    return (
        db.query(FileAttachment)
        .filter(FileAttachment.meeting_id == meeting_id)
        .order_by(FileAttachment.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


async def download_file_attachment(
    db: Session,
    attachment_id: int,
    user_id: int,
) -> Tuple[bytes, str, str]:
    """Download a file attachment after verifying authorization."""
    attachment = get_file_attachment(db, attachment_id)
    if not attachment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found",
        )

    if attachment.uploader_id != user_id:
        if attachment.conversation_id is not None:
            participant = (
                db.query(ConversationParticipant)
                .filter(
                    ConversationParticipant.conversation_id == attachment.conversation_id,
                    ConversationParticipant.user_id == user_id,
                )
                .first()
            )
            if not participant:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Not authorized to download this file",
                )
        elif attachment.meeting_id is not None:
            meeting = db.query(Meeting).filter(Meeting.id == attachment.meeting_id).first()
            if not meeting or (
                meeting.created_by != user_id
                and not (
                    db.query(MeetingParticipant)
                    .filter(
                        MeetingParticipant.meeting_id == attachment.meeting_id,
                        MeetingParticipant.user_id == user_id,
                    )
                    .first()
                )
            ):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Not authorized to download this file",
                )
        else:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to download this file",
            )

    try:
        file_data, storage_mime = await storage.download_file(attachment.stored_filename)
    except FileNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found in storage",
        )

    return file_data, sanitize_filename(attachment.original_filename), attachment.mime_type or storage_mime


async def delete_file_attachment(
    db: Session,
    attachment_id: int,
    user_id: int,
) -> bool:
    """Delete a file attachment (uploader only)."""
    attachment = get_file_attachment(db, attachment_id)
    if not attachment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found",
        )

    if attachment.uploader_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to delete this file",
        )

    try:
        await storage.delete_file(attachment.stored_filename)
    except Exception:
        pass

    db.delete(attachment)
    db.commit()
    return True
