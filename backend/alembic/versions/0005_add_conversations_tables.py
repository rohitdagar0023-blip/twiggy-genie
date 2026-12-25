"""Add Supabase/PostgreSQL conversation persistence tables with RLS enabled.

Revision ID: 0005_add_conversations_tables
Revises: 0004_enable_rls_public_tables
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0005_add_conversations_tables"
down_revision: str | Sequence[str] | None = "0004_enable_rls_public_tables"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "conversations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=120), nullable=False, server_default="New conversation"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("idx_conversations_user_updated", "conversations", ["user_id", "updated_at"])

    op.create_table(
        "conversation_messages",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "conversation_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("conversations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("seq", sa.Integer(), nullable=False),
        sa.Column("role", sa.String(length=16), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("tool_traces", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("dishes", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("preview", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.CheckConstraint("role IN ('user', 'assistant')", name="ck_conv_messages_role"),
        sa.CheckConstraint("seq >= 0", name="ck_conv_messages_seq_nonneg"),
        sa.UniqueConstraint("conversation_id", "seq", name="uq_conv_messages_conv_seq"),
    )
    op.create_index(
        "idx_conv_messages_conv_seq", "conversation_messages", ["conversation_id", "seq"]
    )

    op.execute("ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;")
    op.execute("ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;")


def downgrade() -> None:
    op.drop_index("idx_conv_messages_conv_seq", table_name="conversation_messages")
    op.drop_table("conversation_messages")
    op.drop_index("idx_conversations_user_updated", table_name="conversations")
    op.drop_table("conversations")
