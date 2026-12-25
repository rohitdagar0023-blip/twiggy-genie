"""Independent backend budget and high-value order threshold guard.

Calculates the complete order total including all configured charges, refuses to
silently override a user's saved budget, and always enforces an extra explicit
confirmation above ₹2,000 even when the user's budget is higher.
"""

from __future__ import annotations

from dataclasses import dataclass
import math

from app.config import get_settings
from app.services.policy import CommerceError


@dataclass(frozen=True)
class OrderTotals:
    subtotal_amount: int
    delivery_fee: int
    packaging_fee: int
    tax_amount: int
    total_amount: int


@dataclass(frozen=True)
class BudgetEvaluation:
    total_amount: int
    profile_budget: int | None
    within_budget: bool | None
    requires_budget_approval: bool
    requires_second_confirm: bool
    confirmations_required: int
    message: str | None = None


def calculate_order_charges(
    subtotal_amount: int,
    *,
    delivery_fee_inr: int | None = None,
    packaging_fee_inr: int | None = None,
    tax_rate_percent: float | None = None,
) -> OrderTotals:
    """Calculate the full order total including configured delivery, packaging, and tax."""
    if subtotal_amount < 0:
        raise CommerceError("Subtotal cannot be negative.", status_code=400, code="invalid_subtotal")

    settings = get_settings()
    delivery_fee = (
        delivery_fee_inr if delivery_fee_inr is not None else settings.delivery_fee_inr
    )
    packaging_fee = (
        packaging_fee_inr if packaging_fee_inr is not None else settings.packaging_fee_inr
    )
    tax_rate = (
        tax_rate_percent if tax_rate_percent is not None else settings.tax_rate_percent
    )

    if delivery_fee < 0 or packaging_fee < 0 or tax_rate < 0:
        raise CommerceError("Configured charges cannot be negative.", status_code=500, code="invalid_charges")

    taxable_base = subtotal_amount + delivery_fee + packaging_fee
    tax_amount = int(math.floor((taxable_base * tax_rate / 100.0) + 0.5))
    total_amount = taxable_base + tax_amount

    return OrderTotals(
        subtotal_amount=subtotal_amount,
        delivery_fee=delivery_fee,
        packaging_fee=packaging_fee,
        tax_amount=tax_amount,
        total_amount=total_amount,
    )


def evaluate_budget(
    total_amount: int,
    profile_budget: int | None,
    *,
    high_value_threshold: int | None = None,
) -> BudgetEvaluation:
    """Evaluate total order cost against saved budget and high-value confirmation rule."""
    settings = get_settings()
    threshold = (
        high_value_threshold
        if high_value_threshold is not None
        else settings.order_double_confirm_threshold_inr
    )

    within_budget: bool | None = None
    requires_budget_approval = False
    messages: list[str] = []

    if profile_budget is not None:
        within_budget = total_amount <= profile_budget
        if not within_budget:
            requires_budget_approval = True
            messages.append(
                f"Order total ₹{total_amount} exceeds your saved budget of ₹{profile_budget}. "
                "Please reduce the cart or explicitly approve a revised spending budget."
            )

    # Always require a second explicit confirmation above ₹2,000, even if budget is higher.
    requires_second_confirm = total_amount > threshold
    if requires_second_confirm:
        messages.append(
            f"Order total ₹{total_amount} exceeds ₹{threshold} and requires an additional "
            "explicit user confirmation."
        )

    return BudgetEvaluation(
        total_amount=total_amount,
        profile_budget=profile_budget,
        within_budget=within_budget,
        requires_budget_approval=requires_budget_approval,
        requires_second_confirm=requires_second_confirm,
        confirmations_required=2 if requires_second_confirm else 1,
        message=" ".join(messages) if messages else None,
    )


def enforce_budget_or_raise(
    total_amount: int,
    profile_budget: int | None,
    *,
    budget_override_approved: bool = False,
    high_value_threshold: int | None = None,
) -> BudgetEvaluation:
    """Block orders exceeding saved budget unless the user explicitly approves a revised budget."""
    evaluation = evaluate_budget(
        total_amount,
        profile_budget,
        high_value_threshold=high_value_threshold,
    )
    if evaluation.requires_budget_approval and not budget_override_approved:
        raise CommerceError(
            f"Order total ₹{total_amount} exceeds your saved budget of ₹{profile_budget}. "
            "Please reduce the cart or approve a revised spending budget (budget_override_approved=true).",
            status_code=409,
            code="budget_exceeded",
        )
    return evaluation
