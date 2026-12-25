"""ORM models for seeded read-only catalog data (restaurants, dishes, dish_allergens)."""

from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Double,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

ALLOWED_ALLERGENS: tuple[str, ...] = (
    "dairy",
    "gluten",
    "soy",
    "peanut",
    "tree_nut",
    "egg",
    "shellfish",
)

ALLOWED_VEG_TYPES: tuple[str, ...] = ("veg", "egg", "nonveg")


class Restaurant(Base):
    """Restaurant catalog record preserving original IDs (R001-R120).

    Note: `description` is UNTRUSTED data (8 records contain prompt injections).
    """

    __tablename__ = "restaurants"
    __table_args__ = (
        CheckConstraint("rating >= 0 AND rating <= 5", name="ck_restaurants_rating_range"),
        CheckConstraint("price_band >= 1 AND price_band <= 4", name="ck_restaurants_price_band_range"),
        Index("idx_restaurants_city_open", "city", "is_open"),
        Index("idx_restaurants_cuisine", "cuisine"),
        Index("idx_restaurants_rating", "rating"),
        Index("idx_restaurants_price_band", "price_band"),
        Index("idx_restaurants_name", "name"),
    )

    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    city: Mapped[str] = mapped_column(Text, nullable=False)
    cuisine: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    lat: Mapped[float] = mapped_column(Double, nullable=False)
    lng: Mapped[float] = mapped_column(Double, nullable=False)
    rating: Mapped[Decimal] = mapped_column(Numeric(2, 1), nullable=False)
    open_hours: Mapped[str] = mapped_column(Text, nullable=False)
    is_open: Mapped[bool] = mapped_column(Boolean, nullable=False)
    price_band: Mapped[int] = mapped_column(SmallInteger, nullable=False)

    dishes: Mapped[list["Dish"]] = relationship(back_populates="restaurant")
    orders: Mapped[list["Order"]] = relationship(back_populates="restaurant")


class Dish(Base):
    """Dish catalog record preserving original IDs (D0001-D3000).

    Notes:
    - `spice_level` allows 0..5 because 430 dataset dishes have spice_level = 0.
    - No UNIQUE(restaurant_id, name) constraint because 739 duplicate name groups
      (and 2 exact attribute duplicates) exist in the source dataset.
    - Diet mapping: user diet 'eggetarian' allows veg_type IN ('veg', 'egg').
    - An empty `dish_allergens` set means NO LISTED allergens in the dataset,
      NOT guaranteed freedom from cross-contact or unlisted ingredients.
    """

    __tablename__ = "dishes"
    __table_args__ = (
        CheckConstraint("veg_type IN ('veg', 'egg', 'nonveg')", name="ck_dishes_veg_type"),
        CheckConstraint("spice_level >= 0 AND spice_level <= 5", name="ck_dishes_spice_level_range"),
        CheckConstraint("price > 0", name="ck_dishes_price_positive"),
        CheckConstraint("prep_minutes > 0", name="ck_dishes_prep_minutes_positive"),
        CheckConstraint("rating >= 0 AND rating <= 5", name="ck_dishes_rating_range"),
        Index("idx_dishes_restaurant", "restaurant_id"),
        Index("idx_dishes_diet_price", "veg_type", "jain_friendly", "price"),
        Index("idx_dishes_spice_prep", "spice_level", "prep_minutes"),
        Index("idx_dishes_rating", "rating"),
        Index("idx_dishes_name", "name"),
    )

    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    restaurant_id: Mapped[str] = mapped_column(
        String(16), ForeignKey("restaurants.id", ondelete="RESTRICT"), nullable=False
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    veg_type: Mapped[str] = mapped_column(Text, nullable=False)
    jain_friendly: Mapped[bool] = mapped_column(Boolean, nullable=False)
    spice_level: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    price: Mapped[int] = mapped_column(Integer, nullable=False)
    prep_minutes: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    rating: Mapped[Decimal] = mapped_column(Numeric(2, 1), nullable=False)

    restaurant: Mapped["Restaurant"] = relationship(back_populates="dishes")
    allergen_rows: Mapped[list["DishAllergen"]] = relationship(
        back_populates="dish", cascade="all, delete-orphan"
    )

    @property
    def allergens(self) -> list[str]:
        """Convenience view of declared allergen codes for this dish."""
        return sorted(row.allergen for row in self.allergen_rows)


class DishAllergen(Base):
    """Structured normalized allergen tag linked to a dish.

    Absence of rows for a dish means no listed allergens in the source dataset,
    NOT medically certified allergen safety or freedom from cross-contact.
    """

    __tablename__ = "dish_allergens"
    __table_args__ = (
        CheckConstraint(
            "allergen IN ('dairy', 'gluten', 'soy', 'peanut', 'tree_nut', 'egg', 'shellfish')",
            name="ck_dish_allergens_allowed",
        ),
        Index("idx_dish_allergens_allergen", "allergen"),
        Index("idx_dish_allergens_dish_id", "dish_id"),
    )

    dish_id: Mapped[str] = mapped_column(
        String(16), ForeignKey("dishes.id", ondelete="CASCADE"), primary_key=True
    )
    allergen: Mapped[str] = mapped_column(Text, primary_key=True)

    dish: Mapped["Dish"] = relationship(back_populates="allergen_rows")
