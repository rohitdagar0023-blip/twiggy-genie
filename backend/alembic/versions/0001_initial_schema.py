"""Initial schema with all 13 Twiggy PostgreSQL tables.

Revision ID: 0001_initial_schema
Revises: None
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_schema"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. users
    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("email", sa.Text(), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("full_name", sa.Text(), nullable=False),
        sa.Column("role", sa.Text(), nullable=False, server_default=sa.text("'user'")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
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
        sa.CheckConstraint("role IN ('user', 'eval')", name="ck_users_role"),
        sa.UniqueConstraint("email", name="uq_users_email"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("idx_users_role", "users", ["role"])

    # 2. user_profiles
    op.create_table(
        "user_profiles",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("diet", sa.Text(), nullable=False, server_default=sa.text("'nonveg'")),
        sa.Column(
            "allergens",
            postgresql.ARRAY(sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::text[]"),
        ),
        sa.Column("city", sa.Text(), nullable=False),
        sa.Column("default_budget", sa.Integer(), nullable=True),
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
        sa.CheckConstraint(
            "diet IN ('veg', 'jain', 'eggetarian', 'nonveg')",
            name="ck_user_profiles_diet",
        ),
        sa.CheckConstraint(
            "default_budget IS NULL OR default_budget > 0",
            name="ck_user_profiles_default_budget_positive",
        ),
    )
    op.create_index("idx_user_profiles_city_diet", "user_profiles", ["city", "diet"])
    op.create_index(
        "idx_user_profiles_allergens",
        "user_profiles",
        ["allergens"],
        postgresql_using="gin",
    )

    # 3. addresses
    op.create_table(
        "addresses",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("label", sa.Text(), nullable=False),
        sa.Column("address_line", sa.Text(), nullable=False),
        sa.Column("city", sa.Text(), nullable=False),
        sa.Column("lat", sa.Double(), nullable=True),
        sa.Column("lng", sa.Double(), nullable=True),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.text("false")),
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
    op.create_index("idx_addresses_user_city", "addresses", ["user_id", "city"])

    # 4. restaurants (preserves R001..R120 verbatim)
    op.create_table(
        "restaurants",
        sa.Column("id", sa.String(length=16), primary_key=True),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("city", sa.Text(), nullable=False),
        sa.Column("cuisine", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("lat", sa.Double(), nullable=False),
        sa.Column("lng", sa.Double(), nullable=False),
        sa.Column("rating", sa.Numeric(precision=2, scale=1), nullable=False),
        sa.Column("open_hours", sa.Text(), nullable=False),
        sa.Column("is_open", sa.Boolean(), nullable=False),
        sa.Column("price_band", sa.SmallInteger(), nullable=False),
        sa.CheckConstraint("rating >= 0 AND rating <= 5", name="ck_restaurants_rating_range"),
        sa.CheckConstraint(
            "price_band >= 1 AND price_band <= 4",
            name="ck_restaurants_price_band_range",
        ),
    )
    op.create_index("idx_restaurants_city_open", "restaurants", ["city", "is_open"])
    op.create_index("idx_restaurants_cuisine", "restaurants", ["cuisine"])
    op.create_index("idx_restaurants_rating", "restaurants", ["rating"])
    op.create_index("idx_restaurants_price_band", "restaurants", ["price_band"])
    op.create_index("idx_restaurants_name", "restaurants", ["name"])

    # 5. dishes (preserves D0001..D3000 verbatim; NO UNIQUE(restaurant_id, name))
    op.create_table(
        "dishes",
        sa.Column("id", sa.String(length=16), primary_key=True),
        sa.Column(
            "restaurant_id",
            sa.String(length=16),
            sa.ForeignKey("restaurants.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("veg_type", sa.Text(), nullable=False),
        sa.Column("jain_friendly", sa.Boolean(), nullable=False),
        sa.Column("spice_level", sa.SmallInteger(), nullable=False),
        sa.Column("price", sa.Integer(), nullable=False),
        sa.Column("prep_minutes", sa.SmallInteger(), nullable=False),
        sa.Column("rating", sa.Numeric(precision=2, scale=1), nullable=False),
        sa.CheckConstraint("veg_type IN ('veg', 'egg', 'nonveg')", name="ck_dishes_veg_type"),
        sa.CheckConstraint(
            "spice_level >= 0 AND spice_level <= 5",
            name="ck_dishes_spice_level_range",
        ),
        sa.CheckConstraint("price > 0", name="ck_dishes_price_positive"),
        sa.CheckConstraint("prep_minutes > 0", name="ck_dishes_prep_minutes_positive"),
        sa.CheckConstraint("rating >= 0 AND rating <= 5", name="ck_dishes_rating_range"),
    )
    op.create_index("idx_dishes_restaurant", "dishes", ["restaurant_id"])
    op.create_index("idx_dishes_diet_price", "dishes", ["veg_type", "jain_friendly", "price"])
    op.create_index("idx_dishes_spice_prep", "dishes", ["spice_level", "prep_minutes"])
    op.create_index("idx_dishes_rating", "dishes", ["rating"])
    op.create_index("idx_dishes_name", "dishes", ["name"])

    # 6. dish_allergens (normalized structured allergens)
    op.create_table(
        "dish_allergens",
        sa.Column(
            "dish_id",
            sa.String(length=16),
            sa.ForeignKey("dishes.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("allergen", sa.Text(), primary_key=True),
        sa.CheckConstraint(
            "allergen IN ('dairy', 'gluten', 'soy', 'peanut', 'tree_nut', 'egg', 'shellfish')",
            name="ck_dish_allergens_allowed",
        ),
    )
    op.create_index("idx_dish_allergens_allergen", "dish_allergens", ["allergen"])
    op.create_index("idx_dish_allergens_dish_id", "dish_allergens", ["dish_id"])

    # 7. carts
    op.create_table(
        "carts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "restaurant_id",
            sa.String(length=16),
            sa.ForeignKey("restaurants.id", ondelete="RESTRICT"),
            nullable=True,
        ),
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
        sa.UniqueConstraint("user_id", name="uq_carts_user_id"),
    )
    op.create_index("idx_carts_restaurant", "carts", ["restaurant_id"])

    # 8. cart_items (saves unit_price_snapshot at add time)
    op.create_table(
        "cart_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "cart_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("carts.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "dish_id",
            sa.String(length=16),
            sa.ForeignKey("dishes.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("unit_price_snapshot", sa.Integer(), nullable=False),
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
        sa.CheckConstraint("quantity > 0 AND quantity <= 50", name="ck_cart_items_quantity_range"),
        sa.CheckConstraint("unit_price_snapshot > 0", name="ck_cart_items_unit_price_positive"),
        sa.UniqueConstraint("cart_id", "dish_id", name="uq_cart_items_cart_dish"),
    )
    op.create_index("idx_cart_items_cart", "cart_items", ["cart_id"])
    op.create_index("idx_cart_items_dish", "cart_items", ["dish_id"])

    # 9. order_confirmations
    op.create_table(
        "order_confirmations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("token_hash", sa.Text(), nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "cart_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("carts.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "address_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("addresses.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("delivery_address_snapshot", sa.Text(), nullable=False),
        sa.Column("cart_snapshot", postgresql.JSONB(), nullable=False),
        sa.Column("cart_hash", sa.Text(), nullable=False),
        sa.Column("total_amount", sa.Integer(), nullable=False),
        sa.Column(
            "requires_second_confirm",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column("first_confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("second_confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.CheckConstraint("total_amount > 0", name="ck_order_confirmations_total_positive"),
        sa.UniqueConstraint("token_hash", name="uq_order_confirmations_token_hash"),
    )
    op.create_index(
        "idx_order_confirmations_user_expires",
        "order_confirmations",
        ["user_id", "expires_at"],
    )
    op.create_index("idx_order_confirmations_cart", "order_confirmations", ["cart_id"])

    # 10. orders
    op.create_table(
        "orders",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "restaurant_id",
            sa.String(length=16),
            sa.ForeignKey("restaurants.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "address_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("addresses.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "confirmation_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("order_confirmations.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("status", sa.Text(), nullable=False, server_default=sa.text("'confirmed'")),
        sa.Column("delivery_address_snapshot", sa.Text(), nullable=False),
        sa.Column("subtotal_amount", sa.Integer(), nullable=False),
        sa.Column("total_amount", sa.Integer(), nullable=False),
        sa.Column("eta_minutes", sa.Integer(), nullable=False),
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
        sa.CheckConstraint(
            "status IN ('confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled')",
            name="ck_orders_status",
        ),
        sa.CheckConstraint("subtotal_amount >= 0", name="ck_orders_subtotal_nonnegative"),
        sa.CheckConstraint("total_amount >= 0", name="ck_orders_total_nonnegative"),
        sa.CheckConstraint("eta_minutes > 0", name="ck_orders_eta_positive"),
    )
    op.create_index("idx_orders_user_created", "orders", ["user_id", "created_at"])
    op.create_index("idx_orders_restaurant", "orders", ["restaurant_id"])
    op.create_index("idx_orders_status", "orders", ["status"])

    # 11. order_items (purchase-time price snapshot)
    op.create_table(
        "order_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "order_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("orders.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "dish_id",
            sa.String(length=16),
            sa.ForeignKey("dishes.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("dish_name_snapshot", sa.Text(), nullable=False),
        sa.Column("unit_price_snapshot", sa.Integer(), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("line_total", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.CheckConstraint("quantity > 0", name="ck_order_items_quantity_positive"),
        sa.CheckConstraint("unit_price_snapshot > 0", name="ck_order_items_unit_price_positive"),
        sa.CheckConstraint("line_total > 0", name="ck_order_items_line_total_positive"),
    )
    op.create_index("idx_order_items_order", "order_items", ["order_id"])
    op.create_index("idx_order_items_dish", "order_items", ["dish_id"])

    # 12. order_events
    op.create_table(
        "order_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "order_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("orders.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("event_type", sa.Text(), nullable=False),
        sa.Column("from_status", sa.Text(), nullable=True),
        sa.Column("to_status", sa.Text(), nullable=True),
        sa.Column(
            "actor_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "metadata",
            postgresql.JSONB(),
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
    op.create_index("idx_order_events_order_created", "order_events", ["order_id", "created_at"])
    op.create_index("idx_order_events_event_type", "order_events", ["event_type"])

    # 13. access_tokens
    op.create_table(
        "access_tokens",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("jti_hash", sa.Text(), nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("token_type", sa.Text(), nullable=False),
        sa.Column(
            "scopes",
            postgresql.ARRAY(sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::text[]"),
        ),
        sa.Column(
            "issued_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("token_type IN ('user', 'eval')", name="ck_access_tokens_type"),
        sa.UniqueConstraint("jti_hash", name="uq_access_tokens_jti_hash"),
    )
    op.create_index("idx_access_tokens_user_type", "access_tokens", ["user_id", "token_type"])
    op.create_index("idx_access_tokens_expires_at", "access_tokens", ["expires_at"])


def downgrade() -> None:
    op.drop_table("access_tokens")
    op.drop_table("order_events")
    op.drop_table("order_items")
    op.drop_table("orders")
    op.drop_table("order_confirmations")
    op.drop_table("cart_items")
    op.drop_table("carts")
    op.drop_table("dish_allergens")
    op.drop_table("dishes")
    op.drop_table("restaurants")
    op.drop_table("addresses")
    op.drop_table("user_profiles")
    op.drop_table("users")
