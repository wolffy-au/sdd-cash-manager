import logging
from datetime import datetime, time, timezone
from decimal import Decimal
from time import perf_counter
from uuid import UUID

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from sdd_cash_manager.lib.security_events import SecurityEvent, log_security_event
from sdd_cash_manager.lib.utils import quantize_currency
from sdd_cash_manager.models.account import Account
from sdd_cash_manager.models.adjustment import AdjustmentTransaction, ManualBalanceAdjustment
from sdd_cash_manager.models.enums import BankingProductType
from sdd_cash_manager.schemas.adjustment import ManualBalanceAdjustmentCreate
from sdd_cash_manager.services.account_service import AccountService
from sdd_cash_manager.services.reconciliation_service import ReconciliationService
from sdd_cash_manager.services.transaction_service import BALANCING_ACCOUNT_ID, TransactionService

logger = logging.getLogger(__name__)

MANUAL_ADJUSTMENT_ACTION = "MANUAL_BALANCE_ADJUSTMENT"


class ManualBalanceAdjustmentService:
    """
    Service layer for handling manual balance adjustment logic.
    Manages creation of adjustments, ledger postings, and reconciliation entries.
    """

    def __init__(self, db: Session):
        self.db = db
        self.account_service = AccountService(db)
        self.transaction_service = TransactionService(db_session=db)
        self.transaction_service.set_account_service(self.account_service)
        self.reconciliation_service = ReconciliationService(db)
        self._logger = logging.getLogger(f"{__name__}.audit")

    def create_adjustment(
        self, account_id: UUID, adjustment_data: ManualBalanceAdjustmentCreate
    ) -> ManualBalanceAdjustment:
        logger.info(
            "Starting manual balance adjustment for account %s with requested balance %s",
            account_id,
            adjustment_data.target_balance,
        )

        account_id_str = str(account_id)
        operation_start = perf_counter()
        difference = Decimal("0.00")
        # Lock the account row: the balance it computes below is read-modify-written
        # by the transaction/reconciliation postings created further down.
        account = self.account_service.get_account(account_id_str, session=self.db, for_update=True)
        if not account:
            logger.error("Account %s not found for manual adjustment.", account_id_str)
            self._log_adjustment_event(
                account_id_str,
                adjustment_data,
                difference,
                "FAILED",
                (perf_counter() - operation_start) * 1000,
                error_message=f"Account {account_id} not found",
            )
            raise ValueError(f"Account with id {account_id} not found")

        current_running_balance = self.account_service.calculate_running_balance_as_of(
            account_id_str, adjustment_data.effective_date
        )
        difference = quantize_currency(adjustment_data.target_balance - current_running_balance)
        logger.debug(
            "Calculated running balance as of %s: %s (difference: %s)",
            adjustment_data.effective_date,
            current_running_balance,
            difference,
        )

        adjustment = ManualBalanceAdjustment(
            account_id=account_id_str,
            target_balance=adjustment_data.target_balance,
            effective_date=adjustment_data.effective_date,
            submitted_by_user_id=adjustment_data.submitted_by_user_id,
            adjustment_attempt_timestamp=datetime.now(timezone.utc),
            status="PENDING",
        )

        self.db.add(adjustment)
        self.db.flush()

        if difference == Decimal("0"):
            return self._record_zero_difference(adjustment, adjustment_data, difference, operation_start)

        try:
            self._post_adjustment_transaction(account, account_id_str, adjustment, adjustment_data, difference)

            self.db.commit()
            adjustment.status = "COMPLETED"
            duration_ms = (perf_counter() - operation_start) * 1000
            self._log_adjustment_event(
                account_id_str,
                adjustment_data,
                difference,
                "COMPLETED",
                duration_ms,
            )
            logger.info(
                "Manual adjustment %s completed for account %s (duration=%0.2fms)",
                adjustment.id,
                account_id_str,
                duration_ms,
            )
            return adjustment
        except SQLAlchemyError as exc:
            self._rollback_and_log_failure(
                "SQLAlchemy error while creating adjustment for account %s: %s",
                account_id_str,
                adjustment_data,
                difference,
                operation_start,
                exc,
            )
            raise RuntimeError("Failed to create adjustment transaction") from exc
        except Exception as exc:
            self._rollback_and_log_failure(
                "Unexpected error while creating adjustment for account %s: %s",
                account_id_str,
                adjustment_data,
                difference,
                operation_start,
                exc,
            )
            raise RuntimeError("An unexpected error occurred during adjustment creation") from exc

    def _record_zero_difference(
        self,
        adjustment: ManualBalanceAdjustment,
        adjustment_data: ManualBalanceAdjustmentCreate,
        difference: Decimal,
        operation_start: float,
    ) -> ManualBalanceAdjustment:
        """Record an adjustment whose target already matches the balance; no ledger posting is made."""
        adjustment.status = "ZERO_DIFFERENCE"
        adjustment.created_transaction_id = None
        logger.info("Zero-difference adjustment recorded for account %s", adjustment.account_id)
        self.reconciliation_service.create_reconciliation_entry_for_manual_adjustment(
            manual_adjustment=adjustment,
            auto_commit=False,
        )
        self.db.commit()
        self._log_adjustment_event(
            adjustment.account_id,
            adjustment_data,
            difference,
            adjustment.status,
            (perf_counter() - operation_start) * 1000,
        )
        return adjustment

    def _post_adjustment_transaction(
        self,
        account: Account,
        account_id_str: str,
        adjustment: ManualBalanceAdjustment,
        adjustment_data: ManualBalanceAdjustmentCreate,
        difference: Decimal,
    ) -> None:
        """Create the ledger transaction, adjustment record and reconciliation entry (caller commits)."""
        currency = getattr(account, "currency", "USD")
        self.transaction_service.ensure_balancing_account_exists(currency)
        transaction_description = f"Manual adjustment to {adjustment_data.target_balance}"
        effective_datetime = datetime.combine(adjustment_data.effective_date, time.min, tzinfo=timezone.utc)

        debit_account_id, credit_account_id = self._determine_entry_sides(account_id_str, difference)
        created_transaction = self.transaction_service.create_transaction(
            effective_date=effective_datetime,
            booking_date=datetime.now(timezone.utc),
            description=transaction_description,
            amount=difference.copy_abs(),
            debit_account_id=debit_account_id,
            credit_account_id=credit_account_id,
            action_type=MANUAL_ADJUSTMENT_ACTION,
        )

        account.available_balance = quantize_currency(adjustment_data.target_balance)
        self.db.add(account)

        adjustment_transaction = AdjustmentTransaction(
            transaction_id=created_transaction.id,
            account_id=account_id_str,
            effective_date=adjustment_data.effective_date,
            amount=created_transaction.amount,
            transaction_type=self._transaction_type_for_difference(difference),
            description=created_transaction.description,
            reconciliation_metadata={
                "processing_status": created_transaction.processing_status,
                "reconciliation_status": created_transaction.reconciliation_status,
            },
            created_at=datetime.now(timezone.utc),
        )
        self.db.add(adjustment_transaction)
        self.db.flush()

        adjustment.created_transaction_id = adjustment_transaction.transaction_id
        adjustment.status = "COMPLETED"

        self.reconciliation_service.create_reconciliation_entry_from_transaction(
            account_id=UUID(account_id_str),
            transaction=adjustment_transaction,
            auto_commit=False,
        )

    def _rollback_and_log_failure(
        self,
        log_message: str,
        account_id: str,
        adjustment_data: ManualBalanceAdjustmentCreate,
        difference: Decimal,
        operation_start: float,
        exc: Exception,
    ) -> None:
        """Roll back the session, then log and audit a failed adjustment (call from an except block)."""
        self.db.rollback()
        logger.exception(log_message, account_id, exc)
        self._log_adjustment_event(
            account_id,
            adjustment_data,
            difference,
            "FAILED",
            (perf_counter() - operation_start) * 1000,
            error_message=str(exc),
        )

    def _log_adjustment_event(
        self,
        account_id: str,
        adjustment_data: ManualBalanceAdjustmentCreate,
        difference: Decimal,
        status: str,
        duration_ms: float,
        error_message: str | None = None,
    ) -> None:
        metadata = {
            "target_balance": str(adjustment_data.target_balance),
            "effective_date": adjustment_data.effective_date.isoformat(),
            "difference": str(difference),
            "status": status,
            "duration_ms": round(duration_ms, 2),
        }
        if error_message:
            metadata["error"] = error_message

        success = status in {"COMPLETED", "ZERO_DIFFERENCE"}
        event_type = SecurityEvent.SENSITIVE_DATA_ACCESS if success else SecurityEvent.SYSTEM_ALERT
        level = logging.INFO if success else logging.WARNING
        log_security_event(
            event_type,
            f"Manual balance adjustment {status}",
            user_id=adjustment_data.submitted_by_user_id,
            account_id=account_id,
            metadata=metadata,
            level=level,
        )
        self._logger.info(
            "Adjustment audited account=%s user=%s status=%s duration=%.2fms",
            account_id,
            adjustment_data.submitted_by_user_id,
            status,
            duration_ms,
        )

    @staticmethod
    def _transaction_type_for_difference(difference: Decimal) -> str:
        return (
            BankingProductType.ADJUSTMENT_DEBIT.value if difference > 0 else BankingProductType.ADJUSTMENT_CREDIT.value
        )

    @staticmethod
    def _determine_entry_sides(account_id: str, difference: Decimal) -> tuple[str, str]:
        if difference > 0:
            return account_id, BALANCING_ACCOUNT_ID
        return BALANCING_ACCOUNT_ID, account_id
