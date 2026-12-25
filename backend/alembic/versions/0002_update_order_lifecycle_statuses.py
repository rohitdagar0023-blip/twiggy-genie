"""Update orders.status constraint to canonical uppercase lifecycle states.

Revision ID: 0002_order_lifecycle_statuses
Revises: 0001_initial_schema
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_order_lifecycle_statuses"
down_revision: str | Sequence[str] | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("ck_orders_status", "orders", type_="check")
    op.execute("UPDATE orders SET status = 'PLACED' WHERE status = 'confirmed'")
    op.execute("UPDATE orders SET status = 'PREPARING' WHERE status = 'preparing'")
    op.execute("UPDATE orders SET status = 'OUT_FOR_DELIVERY' WHERE status = 'out_for_delivery'")
    op.execute("UPDATE orders SET status = 'DELIVERED' WHERE status = 'delivered'")
    op.execute("UPDATE orders SET status = 'CANCELLED' WHERE status = 'cancelled'")
    op.alter_column(
        "orders",
        "status",
        server_default=sa.text("'PLACED'"),
    )
    op.create_check_constraint(
        "ck_orders_status",
        "orders",
        "status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_orders_status", "orders", type_="check")
    op.execute("UPDATE orders SET status = 'confirmed' WHERE status IN ('PLACED', 'ACCEPTED')")
    op.execute("UPDATE orders SET status = 'preparing' WHERE status = 'PREPARING'")
    op.execute("UPDATE orders SET status = 'out_for_delivery' WHERE status = 'OUT_FOR_DELIVERY'")
    op.execute("UPDATE orders SET status = 'delivered' WHERE status = 'DELIVERED'")
    op.execute("UPDATE orders SET status = 'cancelled' WHERE status = 'CANCELLED'")
    op.alter_column(
        "orders",
        "status",
        server_default=sa.text("'confirmed'"),
    )
    op.create_check_constraint(
        "ck_orders_status",
        "orders",
        "status IN ('confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled')",
    )
