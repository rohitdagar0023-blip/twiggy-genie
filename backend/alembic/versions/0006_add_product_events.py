"""Add privacy-safe product_events analytics table with RLS enabled.

Revision ID: 0006_add_product_events
Revises: 0005_add_conversations_tables
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0006_add_product_events"
down_revision: str | Sequence[str] | None = "0005_add_conversations_tables"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "product_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("session_id", sa.String(length=64), nullable=True),
        sa.Column("event_name", sa.String(length=64), nullable=False),
        sa.Column("source", sa.String(length=24), nullable=False, server_default="api"),
        sa.Column(
            "properties",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("idx_product_events_name_created", "product_events", ["event_name", "created_at"])
    op.create_index("idx_product_events_user_created", "product_events", ["user_id", "created_at"])
    op.execute("ALTER TABLE public.product_events ENABLE ROW LEVEL SECURITY;")


def downgrade() -> None:
    op.drop_index("idx_product_events_user_created", table_name="product_events")
    op.drop_index("idx_product_events_name_created", table_name="product_events")
    op.drop_table("product_events")
