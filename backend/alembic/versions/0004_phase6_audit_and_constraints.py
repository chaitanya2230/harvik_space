"""Add Phase 6 audit_logs table, meeting timezone, foreign keys, and indexes.

Revision ID: 0004_phase6_audit_and_constraints
Revises: 0003_phase5_tables
Create Date: 2026-12-20 00:00:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0004_phase6_audit"
down_revision: Union[str, None] = "0003_phase5_tables"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Create audit_logs table (missing from earlier migrations)
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.Column("action", sa.String(length=50), nullable=False),
        sa.Column("target_type", sa.String(length=50), nullable=True),
        sa.Column("target_id", sa.Integer(), nullable=True),
        sa.Column("details", sa.String(length=1000), nullable=True),
        sa.Column("ip_address", sa.String(length=45), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_audit_logs_id", "audit_logs", ["id"], unique=False)
    op.create_index("ix_audit_logs_actor_id", "audit_logs", ["actor_id"], unique=False)
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"], unique=False)
    op.create_index("ix_audit_logs_target_id", "audit_logs", ["target_id"], unique=False)

    # 2. Add missing updated_at to meeting_invitations and timezone_name to meetings
    op.add_column(
        "meeting_invitations",
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.add_column(
        "meetings",
        sa.Column("timezone_name", sa.String(length=64), server_default="UTC", nullable=False),
    )
    op.create_index("ix_meetings_status", "meetings", ["status"], unique=False)

    # 3. Add Foreign Keys, Unique Constraints, and Composite Indexes
    op.create_foreign_key("fk_meetings_created_by", "meetings", "users", ["created_by"], ["id"], ondelete="CASCADE")
    op.create_foreign_key(
        "fk_mp_meeting_id", "meeting_participants", "meetings", ["meeting_id"], ["id"], ondelete="CASCADE"
    )
    op.create_foreign_key(
        "fk_mp_user_id", "meeting_participants", "users", ["user_id"], ["id"], ondelete="CASCADE"
    )
    op.create_unique_constraint("uq_meeting_participant", "meeting_participants", ["meeting_id", "user_id"])

    op.create_foreign_key(
        "fk_conversations_created_by", "conversations", "users", ["created_by"], ["id"], ondelete="CASCADE"
    )
    op.create_foreign_key(
        "fk_cp_conversation_id",
        "conversation_participants",
        "conversations",
        ["conversation_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_foreign_key(
        "fk_cp_user_id", "conversation_participants", "users", ["user_id"], ["id"], ondelete="CASCADE"
    )
    op.create_unique_constraint(
        "uq_conversation_participant", "conversation_participants", ["conversation_id", "user_id"]
    )

    op.create_foreign_key(
        "fk_messages_conversation_id", "messages", "conversations", ["conversation_id"], ["id"], ondelete="CASCADE"
    )
    op.create_foreign_key("fk_messages_sender_id", "messages", "users", ["sender_id"], ["id"], ondelete="CASCADE")
    op.create_index("ix_messages_conv_created", "messages", ["conversation_id", "created_at"], unique=False)

    op.create_foreign_key(
        "fk_mi_meeting_id", "meeting_invitations", "meetings", ["meeting_id"], ["id"], ondelete="CASCADE"
    )
    op.create_foreign_key(
        "fk_mi_inviter_id", "meeting_invitations", "users", ["inviter_id"], ["id"], ondelete="CASCADE"
    )
    op.create_foreign_key(
        "fk_mi_invitee_id", "meeting_invitations", "users", ["invitee_id"], ["id"], ondelete="CASCADE"
    )

    op.create_foreign_key(
        "fk_notifications_user_id", "notifications", "users", ["user_id"], ["id"], ondelete="CASCADE"
    )
    op.create_index("ix_notifications_related_entity_id", "notifications", ["related_entity_id"], unique=False)
    op.create_index(
        "ix_notifications_user_read_created",
        "notifications",
        ["user_id", "is_read", "created_at"],
        unique=False,
    )

    op.create_foreign_key(
        "fk_files_uploader_id", "file_attachments", "users", ["uploader_id"], ["id"], ondelete="CASCADE"
    )
    op.create_foreign_key(
        "fk_files_conversation_id",
        "file_attachments",
        "conversations",
        ["conversation_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_foreign_key(
        "fk_files_meeting_id", "file_attachments", "meetings", ["meeting_id"], ["id"], ondelete="CASCADE"
    )


def downgrade() -> None:
    op.drop_constraint("fk_files_meeting_id", "file_attachments", type_="foreignkey")
    op.drop_constraint("fk_files_conversation_id", "file_attachments", type_="foreignkey")
    op.drop_constraint("fk_files_uploader_id", "file_attachments", type_="foreignkey")

    op.drop_index("ix_notifications_user_read_created", table_name="notifications")
    op.drop_index("ix_notifications_related_entity_id", table_name="notifications")
    op.drop_constraint("fk_notifications_user_id", "notifications", type_="foreignkey")

    op.drop_constraint("fk_mi_invitee_id", "meeting_invitations", type_="foreignkey")
    op.drop_constraint("fk_mi_inviter_id", "meeting_invitations", type_="foreignkey")
    op.drop_constraint("fk_mi_meeting_id", "meeting_invitations", type_="foreignkey")

    op.drop_index("ix_messages_conv_created", table_name="messages")
    op.drop_constraint("fk_messages_sender_id", "messages", type_="foreignkey")
    op.drop_constraint("fk_messages_conversation_id", "messages", type_="foreignkey")

    op.drop_constraint("uq_conversation_participant", "conversation_participants", type_="unique")
    op.drop_constraint("fk_cp_user_id", "conversation_participants", type_="foreignkey")
    op.drop_constraint("fk_cp_conversation_id", "conversation_participants", type_="foreignkey")
    op.drop_constraint("fk_conversations_created_by", "conversations", type_="foreignkey")

    op.drop_constraint("uq_meeting_participant", "meeting_participants", type_="unique")
    op.drop_constraint("fk_mp_user_id", "meeting_participants", type_="foreignkey")
    op.drop_constraint("fk_mp_meeting_id", "meeting_participants", type_="foreignkey")
    op.drop_constraint("fk_meetings_created_by", "meetings", type_="foreignkey")

    op.drop_index("ix_meetings_status", table_name="meetings")
    op.drop_column("meetings", "timezone_name")
    op.drop_column("meeting_invitations", "updated_at")

    op.drop_index("ix_audit_logs_target_id", table_name="audit_logs")
    op.drop_index("ix_audit_logs_action", table_name="audit_logs")
    op.drop_index("ix_audit_logs_actor_id", table_name="audit_logs")
    op.drop_index("ix_audit_logs_id", table_name="audit_logs")
    op.drop_table("audit_logs")
