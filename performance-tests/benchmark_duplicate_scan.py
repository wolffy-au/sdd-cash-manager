"""Benchmark for SC-003: duplicate detection must scan 1,000 transactions in under 3 seconds.

specs/004-transaction-management/spec.md, Success Criteria: "Duplicate detection scans
datasets of 1,000 transactions in under 3 seconds and reports only exact matches for manual
review." `TransactionService.scan_duplicate_candidates` caps its own read at
`DUPLICATE_SCAN_LIMIT = 1000`, so this seeds exactly that many transactions against one
account, several of them exact duplicates, and times the scan.
"""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from time import perf_counter
from uuid import uuid4

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from sdd_cash_manager.models.base import Base
from sdd_cash_manager.services.account_service import AccountService
from sdd_cash_manager.services.transaction_service import TransactionService

ENGINE = create_engine("sqlite:///:memory:")
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=ENGINE)

TRANSACTION_COUNT = 1000
DUPLICATE_GROUP_SIZE = 4  # every 4th transaction repeats amount/date/description
TARGET_SECONDS = 3.0


def run_benchmark(transaction_count: int = TRANSACTION_COUNT) -> float:
    """Seed `transaction_count` transactions and time a single duplicate scan. Returns seconds."""
    Base.metadata.drop_all(bind=ENGINE)
    Base.metadata.create_all(bind=ENGINE)

    # One shared session, mirroring the FastAPI request-scoped session wiring in
    # api/accounts.py: separate session_factory callables for each service would open
    # independent Session objects on the same SQLite connection and corrupt each other's
    # uncommitted transaction state.
    session = SessionLocal()
    account_service = AccountService(db_session=session)
    transaction_service = TransactionService(db_session=session)
    transaction_service.set_account_service(account_service)

    debit_account = account_service.create_account(
        name=f"dup-scan-benchmark-source-{uuid4()}",
        currency="USD",
        accounting_category="ASSET",
        available_balance=Decimal("1000000.00"),
        banking_product_type="BANK",
        notes="Duplicate-scan benchmark source",
    )
    credit_account = account_service.create_account(
        name=f"dup-scan-benchmark-target-{uuid4()}",
        currency="USD",
        accounting_category="ASSET",
        available_balance=Decimal("0.00"),
        banking_product_type="BANK",
        notes="Duplicate-scan benchmark target",
    )

    now = datetime.now(timezone.utc)
    for i in range(transaction_count):
        group = i // DUPLICATE_GROUP_SIZE
        transaction_service.create_transaction(
            effective_date=now,
            booking_date=now,
            description=f"Benchmark group {group}",
            amount=Decimal("17.50"),
            debit_account_id=debit_account.id,
            credit_account_id=credit_account.id,
            action_type="Transfer",
            notes="duplicate-scan benchmark",
            currency="USD",
        )

    start = perf_counter()
    candidates = transaction_service.scan_duplicate_candidates(
        account_id=debit_account.id, scope="account", limit=transaction_count
    )
    duration = perf_counter() - start

    print("--- Duplicate Detection Scan Benchmark (SC-003) ---")
    print(f"Transactions scanned: {transaction_count}")
    print(f"Duplicate candidate groups found: {len(candidates)}")
    print(f"Scan duration: {duration:.3f}s (target: < {TARGET_SECONDS:.0f}s)")

    return duration


if __name__ == "__main__":
    measured_duration = run_benchmark()
    assert measured_duration < TARGET_SECONDS, (
        f"Duplicate scan took {measured_duration:.3f}s, exceeding the {TARGET_SECONDS:.0f}s target."
    )
