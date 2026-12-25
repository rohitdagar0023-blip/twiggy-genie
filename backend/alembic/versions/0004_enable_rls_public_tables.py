"""Enable Row Level Security on all public Twiggy tables for Supabase safety.

Revision ID: 0004_enable_rls_public_tables
Revises: 0003_security_confirm_unique
Create Date: 2026-12-25
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0004_enable_rls_public_tables"
down_revision: str | Sequence[str] | None = "0003_security_confirm_unique"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TWIGGY_TABLES: tuple[str, ...] = (
    "users",
    "user_profiles",
    "addresses",
    "restaurants",
    "dishes",
    "dish_allergens",
    "carts",
    "cart_items",
    "order_confirmations",
    "orders",
    "order_items",
    "order_events",
    "access_tokens",
)


def upgrade() -> None:
    for table in TWIGGY_TABLES:
        op.execute(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY;")


def downgrade() -> None:
    for table in TWIGGY_TABLES:
        op.execute(f"ALTER TABLE public.{table} DISABLE ROW LEVEL SECURITY;")
