"""HTTP tests covering account creation and listing flows (User Story 1)."""

import logging
import uuid
from decimal import Decimal

import pytest
from httpx import AsyncClient

from tests.api.helpers import assert_payload_keys, assert_status

logger = logging.getLogger(__name__) # Initialize logger

REQUIRED_CREATE_KEYS = {"id", "name", "currency", "available_balance", "hidden", "placeholder"}


@pytest.mark.asyncio
async def test_create_and_get_account(api_client: AsyncClient, authenticated_headers: dict[str, str]) -> None:
    """Create an account and then fetch it directly to verify persistence."""
    payload = {
        "name": "Accounts API Test",
        "currency": "USD",
        "accounting_category": "ASSET",
        "banking_product_type": "CHECKING",
        "notes": "Created by automated API tests",
        "available_balance": "1000.00",
    }

    post_response = await api_client.post("/accounts", json=payload, headers=authenticated_headers)
    assert_status(post_response, 201)
    resource = post_response.json()
    assert_payload_keys(resource, REQUIRED_CREATE_KEYS)
    assert resource["name"] == payload["name"]
    assert Decimal(str(resource["available_balance"])) == Decimal(payload["available_balance"])

    account_id = resource["id"]
    get_response = await api_client.get(f"/accounts/{account_id}", headers=authenticated_headers)
    assert_status(get_response, 200)
    fetched = get_response.json()
    assert fetched["id"] == account_id
    assert fetched["name"] == payload["name"]
    assert Decimal(str(fetched["available_balance"])) == Decimal(payload["available_balance"])


@pytest.mark.asyncio
async def test_list_accounts_filters(
    api_client: AsyncClient,
    authenticated_headers: dict[str, str],
    seeded_accounts: dict[str, dict[str, object]],
) -> None:
    """Verify that listing honors search_term, include_hidden, and include_placeholder."""
    visible = seeded_accounts["visible"]
    hidden = seeded_accounts["hidden"]
    placeholder = seeded_accounts["placeholder"]

    response = await api_client.get(
        "/accounts",
        params={
            "search_term": "visible-account",
            "include_hidden": "true",
            "include_placeholder": "true",
        },
        headers=authenticated_headers,
    )
    assert_status(response, 200)
    payload = response.json()
    assert isinstance(payload, list)

    ids = {entry["id"] for entry in payload}
    assert visible["id"] in ids
    assert hidden["id"] in ids
    assert placeholder["id"] in ids

    hidden_entries = [entry for entry in payload if entry["hidden"] is True]
    placeholder_entries = [entry for entry in payload if entry["placeholder"] is True]
    assert any(entry["id"] == hidden["id"] for entry in hidden_entries)
    assert any(entry["id"] == placeholder["id"] for entry in placeholder_entries)


@pytest.mark.asyncio
async def test_account_merge_reparents_entries(
    api_client: AsyncClient,
    authenticated_headers: dict[str, str],
    seeded_accounts: dict[str, dict[str, object]],
) -> None:
    """Merge a child account into a visible target and verify the plan response."""
    target = seeded_accounts["visible"]
    balancing = seeded_accounts["balancing"]

    child_payload = {
        "name": "merge-child",
        "currency": "USD",
        "accounting_category": "ASSET",
        "banking_product_type": "CHECKING",
        "available_balance": "0.00",
        "parent_account_id": target["id"],
    }
    child_resp = await api_client.post("/accounts", json=child_payload, headers=authenticated_headers)
    assert_status(child_resp, 201)
    child = child_resp.json()

    transaction_payload = {
        "transfer_from": child["id"],
        "transfer_to": balancing["id"],
        "action": "TRANSFER",
        "amount": "25.00",
        "currency": "USD",
        "description": "Merge entry",
    }
    txn_response = await api_client.post("/transactions/", json=transaction_payload, headers=authenticated_headers)
    assert_status(txn_response, 201)

    merge_payload = {
        "source_account_id": child["id"],
        "target_account_id": target["id"],
        "reparenting_map": {},
        "audit_notes": "API merge test",
        "initiated_by": "tests",
        "metadata": {"reason": "cleanup"},
    }
    merge_response = await api_client.post("/accounts/merge", json=merge_payload, headers=authenticated_headers)
    assert_status(merge_response, 200)
    body = merge_response.json()
    assert body["status"] == "executed"
    assert body["affected_entries_count"] >= 1
    assert body["target_account_id"] == target["id"]

    # Cleanup the placeholder child after merging
    await api_client.delete(f"/accounts/{child['id']}", headers=authenticated_headers)


@pytest.mark.asyncio
async def test_get_account_entries_returns_register_rows_with_running_balance(
    api_client: AsyncClient,
    authenticated_headers: dict[str, str],
    seeded_accounts: dict[str, dict[str, object]],
) -> None:
    """The register endpoint returns oldest-first rows with signed amounts and a running balance."""
    source = seeded_accounts["visible"]
    destination = seeded_accounts["balancing"]

    first_txn = {
        "transfer_from": source["id"],
        "transfer_to": destination["id"],
        "action": "TRANSFER",
        "amount": "40.00",
        "currency": "USD",
        "description": "Register test first leg",
    }
    second_txn = {
        "transfer_from": destination["id"],
        "transfer_to": source["id"],
        "action": "TRANSFER",
        "amount": "15.00",
        "currency": "USD",
        "description": "Register test second leg",
    }
    first_resp = await api_client.post("/transactions/", json=first_txn, headers=authenticated_headers)
    assert_status(first_resp, 201)
    second_resp = await api_client.post("/transactions/", json=second_txn, headers=authenticated_headers)
    assert_status(second_resp, 201)

    source_entries_resp = await api_client.get(
        f"/accounts/{source['id']}/entries", headers=authenticated_headers
    )
    assert_status(source_entries_resp, 200)
    source_rows = source_entries_resp.json()
    assert len(source_rows) >= 2
    our_rows = [row for row in source_rows if row["description"].startswith("Register test")]
    assert [row["description"] for row in our_rows] == [
        "Register test first leg",
        "Register test second leg",
    ]
    # The signed register amount is debit_amount - credit_amount for this account's
    # entry: the source is the debit leg on the first transaction (transfer_from)
    # and the credit leg on the second (transfer_to), so the sign flips.
    assert Decimal(str(our_rows[0]["amount"])) == Decimal("40.00")
    assert Decimal(str(our_rows[1]["amount"])) == Decimal("-15.00")
    assert our_rows[0]["transfer"] == destination["name"]
    assert our_rows[1]["transfer"] == destination["name"]
    # Newly created transactions are pending reconciliation, so no reconciled label yet.
    assert our_rows[0]["reconciled"] is None
    assert our_rows[1]["reconciled"] is None
    # Running balance accumulates across rows for this account, oldest first.
    first_balance = Decimal(str(our_rows[0]["balance"]))
    second_balance = Decimal(str(our_rows[1]["balance"]))
    assert second_balance == first_balance - Decimal("15.00")

    destination_entries_resp = await api_client.get(
        f"/accounts/{destination['id']}/entries", headers=authenticated_headers
    )
    assert_status(destination_entries_resp, 200)
    destination_rows = destination_entries_resp.json()
    destination_our_rows = [
        row for row in destination_rows if row["description"].startswith("Register test")
    ]
    # Destination's signs are the mirror image of source's for the same transactions.
    assert Decimal(str(destination_our_rows[0]["amount"])) == Decimal("-40.00")
    assert Decimal(str(destination_our_rows[1]["amount"])) == Decimal("15.00")
    assert destination_our_rows[0]["transfer"] == source["name"]


@pytest.mark.asyncio
async def test_get_account_entries_returns_404_for_unknown_account(
    api_client: AsyncClient,
    authenticated_headers: dict[str, str],
) -> None:
    """Requesting the register for a non-existent account yields 404."""
    missing_id = str(uuid.uuid4())
    response = await api_client.get(f"/accounts/{missing_id}/entries", headers=authenticated_headers)
    assert_status(response, 404)
    assert response.json()["detail"] == "Account not found"
