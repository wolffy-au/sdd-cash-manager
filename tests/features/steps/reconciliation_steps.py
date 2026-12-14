"""Step definitions for reconcile_window.feature, wired to /reconciliation/sessions*.

Note: the API has no endpoint to mark a transaction UNCLEARED (newly created
transactions default to PENDING_RECONCILIATION), so this seeds that status
directly via the DB session, matching the precedent in
tests/api/test_transactions.py::test_reconcile_window_zero_difference_flow.
"""

from datetime import date
from decimal import Decimal

from behave import step

from sdd_cash_manager.database import SessionLocal
from sdd_cash_manager.models.enums import ProcessingStatus, ReconciliationStatus
from sdd_cash_manager.models.transaction import Transaction


@step("that transaction is marked completed and uncleared")
def step_mark_transaction_uncleared(context) -> None:
    with SessionLocal() as session:
        txn = session.get(Transaction, context.transaction_id)
        assert txn is not None
        txn.processing_status = ProcessingStatus.COMPLETED
        txn.reconciliation_status = ReconciliationStatus.UNCLEARED
        session.add(txn)
        session.commit()


@step('I open a reconciliation session for today with ending balance "{ending_balance}"')
def step_create_session(context, ending_balance: str) -> None:
    payload = {
        "statement_date": date.today().isoformat(),
        "ending_balance": ending_balance,
    }
    context.response = context.client.post("/reconciliation/sessions", json=payload, headers=context.headers)
    assert context.response.status_code == 200, context.response.text
    context.session_id = context.response.json()["id"]


@step('the session difference should be "{expected_difference}"')
@step('the session difference should now be "{expected_difference}"')
def step_check_session_difference(context, expected_difference: str) -> None:
    body = context.response.json()
    actual = Decimal(str(body["difference"]))
    assert actual == Decimal(expected_difference), f"Expected {expected_difference}, got {actual}"


@step("I list the unreconciled transactions")
def step_list_unreconciled(context) -> None:
    context.response = context.client.get("/reconciliation/sessions/unreconciled", headers=context.headers)


@step("the unreconciled list should include the recorded transaction")
def step_check_unreconciled_list(context) -> None:
    transactions = context.response.json()["transactions"]
    ids = [txn["id"] for txn in transactions]
    assert context.transaction_id in ids, f"{context.transaction_id} not in {ids}"


@step("I select the recorded transaction into the reconciliation session")
def step_select_transaction(context) -> None:
    payload = {"transaction_ids": [context.transaction_id]}
    context.response = context.client.post(
        f"/reconciliation/sessions/{context.session_id}/transactions", json=payload, headers=context.headers
    )
