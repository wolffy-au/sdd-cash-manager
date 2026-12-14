"""Benchmark for SC-002: QuickFill must cut manual field edits by at least 40%.

Per the spec's clarification (specs/004-transaction-management/spec.md, Session 2026-03-21):
run an automated entry script over 1,000 repeat transactions with the same action/currency
and compare manual edits before vs. after QuickFill confirmation.

Each transaction submission has 5 fields a user would otherwise type by hand: transfer_from,
transfer_to, action, amount, memo. Without QuickFill every field is typed manually. With
QuickFill, once a template exists for the action/currency/account pair, confirming it should
pre-fill all five fields (the single-interaction confirmation FR-003 describes), leaving 0
fields to edit as long as the suggested template still matches what the user wants to submit.
"""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from uuid import uuid4

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from sdd_cash_manager.models.base import Base
from sdd_cash_manager.services.account_service import AccountService
from sdd_cash_manager.services.transaction_service import TransactionService

ENGINE = create_engine("sqlite:///:memory:")
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=ENGINE)

MANUAL_FIELD_COUNT = 5  # transfer_from, transfer_to, action, amount, memo
REPEAT_TRANSACTION_COUNT = 1000
TARGET_REDUCTION = 0.40


def _fields_edited_with_quickfill(
    transaction_service: TransactionService,
    action: str,
    currency: str,
    debit_account_id: str,
    credit_account_id: str,
    amount: Decimal,
    memo: str,
) -> int:
    """Return how many of the 5 fields still need manual entry given the top QuickFill match."""
    candidates = transaction_service.rank_quickfill_candidates(
        action_type=action,
        currency=currency,
        limit=1,
        include_unapproved=True,
    )
    if not candidates:
        return MANUAL_FIELD_COUNT

    top = candidates[0]
    matches = (
        top.transfer_from_account_id == debit_account_id
        and top.transfer_to_account_id == credit_account_id
        and top.amount == amount
        and (top.memo or "") == memo
    )
    return 0 if matches else MANUAL_FIELD_COUNT


def run_benchmark(repeat_count: int = REPEAT_TRANSACTION_COUNT) -> float:
    """Run the scripted comparison and return the measured edit-reduction fraction."""
    Base.metadata.drop_all(bind=ENGINE)
    Base.metadata.create_all(bind=ENGINE)

    # Both services must share one Session, mirroring the FastAPI dependency wiring in
    # api/accounts.py (_get_transaction_service_impl): two independently-created sessions
    # on the same SQLite connection interfere with each other's uncommitted transaction state.
    session = SessionLocal()
    account_service = AccountService(db_session=session)
    transaction_service = TransactionService(db_session=session)
    transaction_service.set_account_service(account_service)

    debit_account = account_service.create_account(
        name=f"quickfill-benchmark-source-{uuid4()}",
        currency="USD",
        accounting_category="ASSET",
        available_balance=Decimal("1000000.00"),
        banking_product_type="BANK",
        notes="QuickFill benchmark source",
    )
    credit_account = account_service.create_account(
        name=f"quickfill-benchmark-target-{uuid4()}",
        currency="USD",
        accounting_category="ASSET",
        available_balance=Decimal("0.00"),
        banking_product_type="BANK",
        notes="QuickFill benchmark target",
    )

    action = "Transfer"
    currency = "USD"
    amount = Decimal("42.00")
    memo = "Recurring subscription payment"

    baseline_edits = 0
    quickfill_edits = 0

    for i in range(repeat_count):
        baseline_edits += MANUAL_FIELD_COUNT
        quickfill_edits += _fields_edited_with_quickfill(
            transaction_service, action, currency, debit_account.id, credit_account.id, amount, memo
        )

        transaction_service.create_transaction(
            effective_date=datetime.now(timezone.utc),
            booking_date=datetime.now(timezone.utc),
            description=f"Repeat transaction {i}",
            amount=amount,
            debit_account_id=debit_account.id,
            credit_account_id=credit_account.id,
            action_type=action,
            notes=memo,
            currency=currency,
        )

    reduction = 1 - (quickfill_edits / baseline_edits)

    print("--- QuickFill Edit-Reduction Benchmark (SC-002) ---")
    print(f"Repeat transactions: {repeat_count}")
    print(f"Manual edits without QuickFill: {baseline_edits}")
    print(f"Manual edits with QuickFill: {quickfill_edits}")
    print(f"Measured reduction: {reduction:.2%} (target: >= {TARGET_REDUCTION:.0%})")

    return reduction


if __name__ == "__main__":
    measured_reduction = run_benchmark()
    assert measured_reduction >= TARGET_REDUCTION, (
        f"QuickFill edit reduction {measured_reduction:.2%} fell below the {TARGET_REDUCTION:.0%} target."
    )
