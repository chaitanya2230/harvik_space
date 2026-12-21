"""Storage abstraction layer for secure file storage.

Supports local filesystem storage for development and S3-compatible
object storage for production. All file access is authorized through
the application layer - never exposed via public URLs.
"""

import asyncio
import os
from abc import ABC, abstractmethod
from typing import Tuple

from fastapi import HTTPException, status

from app.config import settings


class StorageAdapter(ABC):
    """Abstract base class for storage adapters."""

    @abstractmethod
    async def upload_file(
        self,
        file_data: bytes,
        stored_filename: str,
        mime_type: str,
    ) -> str:
        """Upload file data and return the storage path/key.

        Args:
            file_data: Raw file bytes.
            stored_filename: Unique generated filename.
            mime_type: MIME type of the file.

        Returns:
            Storage path or key for the uploaded file.
        """

    @abstractmethod
    async def download_file(self, stored_filename: str) -> Tuple[bytes, str]:
        """Download file data and MIME type.

        Args:
            stored_filename: Unique storage filename/key.

        Returns:
            Tuple of (file_bytes, mime_type).

        Raises:
            FileNotFoundError: If the file does not exist.
        """

    @abstractmethod
    async def delete_file(self, stored_filename: str) -> bool:
        """Delete a file from storage.

        Args:
            stored_filename: Unique storage filename/key.

        Returns:
            True if the file was deleted, False if it did not exist.
        """

    @abstractmethod
    async def file_exists(self, stored_filename: str) -> bool:
        """Check if a file exists in storage.

        Args:
            stored_filename: Unique storage filename/key.

        Returns:
            True if the file exists, False otherwise.
        """


class LocalStorageAdapter(StorageAdapter):
    """Local filesystem storage adapter for development.

    Files are stored in a private directory outside of publicly
    accessible frontend directories.
    """

    def __init__(self, storage_path: str = "./storage"):
        self.storage_path = storage_path
        os.makedirs(self.storage_path, exist_ok=True)

    def _get_full_path(self, stored_filename: str) -> str:
        """Get the full filesystem path for a stored file.

        Prevents path traversal by ensuring the resolved path
        stays within the storage directory.
        """
        # Prevent path traversal by rejecting any path separators
        # in the stored filename - these are generated UUIDs anyway
        if "/" in stored_filename or "\\" in stored_filename or ".." in stored_filename:
            raise ValueError("Invalid stored filename: path separators not allowed")

        full_path = os.path.join(self.storage_path, stored_filename)
        # Resolve to absolute path and verify it's within storage directory
        resolved = os.path.realpath(full_path)
        storage_resolved = os.path.realpath(self.storage_path)
        if not resolved.startswith(storage_resolved + os.sep) and resolved != storage_resolved:
            raise ValueError("Invalid file path: path traversal detected")
        return resolved

    async def upload_file(
        self,
        file_data: bytes,
        stored_filename: str,
        mime_type: str,
    ) -> str:
        """Upload file data to local storage without blocking the event loop."""
        full_path = self._get_full_path(stored_filename)

        def _write_sync() -> None:
            with open(full_path, "wb") as f:
                f.write(file_data)

        try:
            await asyncio.to_thread(_write_sync)
        except OSError as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to store file: {str(e)}",
            )
        return stored_filename

    async def download_file(self, stored_filename: str) -> Tuple[bytes, str]:
        """Download file data from local storage without blocking the event loop."""
        full_path = self._get_full_path(stored_filename)
        if not await asyncio.to_thread(os.path.exists, full_path):
            raise FileNotFoundError(f"File not found: {stored_filename}")

        def _read_sync() -> bytes:
            with open(full_path, "rb") as f:
                return f.read()

        try:
            file_data = await asyncio.to_thread(_read_sync)
        except OSError as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to read file: {str(e)}",
            )
        # Determine MIME type from extension
        mime_type = self._get_mime_type(stored_filename)
        return file_data, mime_type

    async def delete_file(self, stored_filename: str) -> bool:
        """Delete a file from local storage."""
        full_path = self._get_full_path(stored_filename)
        if not await asyncio.to_thread(os.path.exists, full_path):
            return False
        try:
            await asyncio.to_thread(os.remove, full_path)
            return True
        except OSError:
            return False

    async def file_exists(self, stored_filename: str) -> bool:
        """Check if a file exists in local storage."""
        full_path = self._get_full_path(stored_filename)
        return await asyncio.to_thread(os.path.exists, full_path)

    @staticmethod
    def _get_mime_type(stored_filename: str) -> str:
        """Determine MIME type from file extension."""
        ext = os.path.splitext(stored_filename)[1].lower()
        mime_map = {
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
        return mime_map.get(ext, "application/octet-stream")


class S3StorageAdapter(StorageAdapter):
    """S3-compatible object storage adapter for production.

    Uses boto3 for S3-compatible storage (AWS S3, MinIO, etc.).
    All credentials are loaded from environment variables.
    """

    def __init__(
        self,
        endpoint: str | None = None,
        bucket: str | None = None,
        region: str | None = None,
        access_key: str | None = None,
        secret_key: str | None = None,
    ):
        import boto3
        from botocore.config import Config

        normalized_bucket = (bucket or "").strip()
        normalized_ak = (access_key or "").strip()
        normalized_sk = (secret_key or "").strip()
        if not normalized_bucket or not normalized_ak or not normalized_sk:
            raise ValueError(
                "S3 storage requires S3_BUCKET, S3_ACCESS_KEY, and S3_SECRET_KEY"
            )

        normalized_endpoint = (endpoint or "").strip() or None
        normalized_region = (region or "").strip() or None

        self.endpoint = normalized_endpoint
        self.bucket = normalized_bucket
        self.region = normalized_region
        cfg_kwargs: dict = {
            "retries": {"max_attempts": 3},
            "signature_version": "s3v4",
        }
        if normalized_endpoint:
            cfg_kwargs["s3"] = {"addressing_style": "path"}

        self.s3_client = boto3.client(
            "s3",
            endpoint_url=normalized_endpoint,
            aws_access_key_id=normalized_ak,
            aws_secret_access_key=normalized_sk,
            region_name=normalized_region,
            config=Config(**cfg_kwargs),
        )

    async def upload_file(
        self,
        file_data: bytes,
        stored_filename: str,
        mime_type: str,
    ) -> str:
        """Upload file data to S3-compatible storage without blocking the event loop."""

        def _put_sync() -> None:
            self.s3_client.put_object(
                Bucket=self.bucket,
                Key=stored_filename,
                Body=file_data,
                ContentType=mime_type,
            )

        try:
            await asyncio.to_thread(_put_sync)
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to store file: {str(e)}",
            )
        return stored_filename

    async def download_file(self, stored_filename: str) -> Tuple[bytes, str]:
        """Download file data from S3-compatible storage without blocking the event loop."""
        from botocore.exceptions import ClientError

        def _get_sync() -> Tuple[bytes, str]:
            response = self.s3_client.get_object(Bucket=self.bucket, Key=stored_filename)
            body = response["Body"]
            try:
                data = body.read()
            finally:
                body.close()
            ctype = response.get("ContentType", "application/octet-stream")
            return data, ctype

        try:
            file_data, mime_type = await asyncio.to_thread(_get_sync)
        except ClientError as e:
            code = str(e.response.get("Error", {}).get("Code", ""))
            if code in ("NoSuchKey", "404", "NotFound"):
                raise FileNotFoundError(f"File not found: {stored_filename}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to read file: {str(e)}",
            )
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to read file: {str(e)}",
            )
        return file_data, mime_type

    async def delete_file(self, stored_filename: str) -> bool:
        """Delete a file from S3-compatible storage without blocking the event loop."""

        def _del_sync() -> None:
            self.s3_client.delete_object(Bucket=self.bucket, Key=stored_filename)

        try:
            await asyncio.to_thread(_del_sync)
            return True
        except Exception:
            return False

    async def file_exists(self, stored_filename: str) -> bool:
        """Check if a file exists in S3-compatible storage without blocking the event loop."""
        from botocore.exceptions import ClientError

        def _head_sync() -> None:
            self.s3_client.head_object(Bucket=self.bucket, Key=stored_filename)

        try:
            await asyncio.to_thread(_head_sync)
            return True
        except ClientError as e:
            code = str(e.response.get("Error", {}).get("Code", ""))
            if code in ("NoSuchKey", "404", "NotFound"):
                return False
            return False
        except Exception:
            return False


def create_storage_adapter() -> StorageAdapter:
    """Factory function to create the appropriate storage adapter.

    Reads STORAGE_TYPE from settings to determine which adapter to use.
    For local storage, no credentials are needed. For S3-compatible
    storage, credentials must be provided via environment variables.
    """
    if settings.storage_type == "s3":
        if not settings.s3_bucket or not settings.s3_access_key or not settings.s3_secret_key:
            raise ValueError(
                "S3 storage requires S3_BUCKET, S3_ACCESS_KEY, and S3_SECRET_KEY environment variables"
            )
        return S3StorageAdapter(
            endpoint=settings.s3_endpoint,
            bucket=settings.s3_bucket,
            region=settings.s3_region,
            access_key=settings.s3_access_key,
            secret_key=settings.s3_secret_key,
        )
    else:
        # Default to local storage
        return LocalStorageAdapter(storage_path=settings.storage_path)


# Singleton storage adapter instance
storage = create_storage_adapter()
