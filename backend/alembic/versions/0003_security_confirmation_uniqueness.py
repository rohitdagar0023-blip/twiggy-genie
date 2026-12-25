"""Add carts.version and unique constraint on orders.confirmation_id.

Revision ID: 0003_security_confirm_unique
Revises: 0002_order_lifecycle_statuses
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003_security_confirm_unique"
down_revision: str | Sequence[str] | None = "0002_order_lifecycle_statuses"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "carts",
        sa.Column("version", sa.Integer(), nullable=False, server_default=sa.text("1")),
    )
    op.create_check_constraint("ck_carts_version_positive", "carts", "version >= 1")
    op.create_unique_constraint(
        "uq_orders_confirmation_id",
        "orders",
        ["confirmation_id"],
    )


def downgrade() -> None:
    op.drop_constraint("uq_orders_confirmation_id", "orders", type_="unique")
    op.drop_constraint("ck_carts_version_positive", "carts", type_="check")
    op.drop_column("carts", "version")
