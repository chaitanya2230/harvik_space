"""Add Phase 5 tables: meeting_invitations, notifications, file_attachments

Revision ID: 0003_phase5_tables
Revises: 0002_phase3_phase4_tables
Create Date: 2026-12-19 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0003_phase5_tables"
down_revision: Union[str, None] = "0002_phase3_phase4_tables"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ### meeting_invitations table (Phase 5) ###
    op.create_table(
        "meeting_invitations",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("meeting_id", sa.Integer(), nullable=False),
        sa.Column("inviter_id", sa.Integer(), nullable=False),
        sa.Column("invitee_id", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="pending"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_meeting_invitations_id"), "meeting_invitations", ["id"], unique=False)
    op.create_index(op.f("ix_meeting_invitations_meeting_id"), "meeting_invitations", ["meeting_id"], unique=False)
    op.create_index(op.f("ix_meeting_invitations_inviter_id"), "meeting_invitations", ["inviter_id"], unique=False)
    op.create_index(op.f("ix_meeting_invitations_invitee_id"), "meeting_invitations", ["invitee_id"], unique=False)

    # ### notifications table (Phase 5) ###
    op.create_table(
        "notifications",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("type", sa.String(length=50), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("content", sa.String(length=1000), nullable=True),
        sa.Column("is_read", sa.Boolean(), nullable=False, server_default="False"),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("related_entity_type", sa.String(length=50), nullable=True),
        sa.Column("related_entity_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_notifications_id"), "notifications", ["id"], unique=False)
    op.create_index(op.f("ix_notifications_user_id"), "notifications", ["user_id"], unique=False)

    # ### file_attachments table (Phase 5) ###
    op.create_table(
        "file_attachments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("uploader_id", sa.Integer(), nullable=False),
        sa.Column("conversation_id", sa.Integer(), nullable=True),
        sa.Column("meeting_id", sa.Integer(), nullable=True),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("stored_filename", sa.String(length=255), nullable=False),
        sa.Column("file_path", sa.String(length=500), nullable=False),
        sa.Column("file_size", sa.Integer(), nullable=False),
        sa.Column("mime_type", sa.String(length=100), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_file_attachments_id"), "file_attachments", ["id"], unique=False)
    op.create_index(op.f("ix_file_attachments_uploader_id"), "file_attachments", ["uploader_id"], unique=False)
    op.create_index(op.f("ix_file_attachments_conversation_id"), "file_attachments", ["conversation_id"], unique=False)
    op.create_index(op.f("ix_file_attachments_meeting_id"), "file_attachments", ["meeting_id"], unique=False)
    op.create_index(op.f("ix_file_attachments_stored_filename"), "file_attachments", ["stored_filename"], unique=True)


def downgrade() -> None:
    op.drop_table("file_attachments")
    op.drop_table("notifications")
    op.drop_table("meeting_invitations")