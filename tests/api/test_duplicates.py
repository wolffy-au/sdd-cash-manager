"""API tests covering duplicate detection and consolidation (US3)."""

from decimal import Decimal

import pytest
from httpx import AsyncClient

from tests.api.helpers import assert_status


def _transaction_payload(debit_account: str, credit_account: str) -> dict[str, object]:
    return {
        "transfer_from": debit_account,
        "transfer_to": credit_account,
        "action": "TRANSFER",
        "amount": "50.00",
        "currency": "USD",
        "description": "Duplicate candidate generation",
        "memo": "auto-duplicate",
    }


@pytest.mark.asyncio
async def test_duplicate_candidate_merge(
    api_client: AsyncClient, authenticated_headers: dict[str, str], seeded_accounts: dict[str, dict[str, object]]
) -> None:
    """Create identical transactions, list the candidate, and merge so only one transaction remains."""
    visible = seeded_accounts["visible"]
    balancing = seeded_accounts["balancing"]

    payload = _transaction_payload(str(visible["id"]), str(balancing["id"]))
    first_response = await api_client.post("/transactions/", json=payload, headers=authenticated_headers)
    second_response = await api_client.post("/transactions/", json=payload, headers=authenticated_headers)
    assert_status(first_response, 201)
    assert_status(second_response, 201)

    duplicates_response = await api_client.get(
        "/accounts/duplicates/",
        params={"account_id": str(visible["id"])},
        headers=authenticated_headers,
    )
    assert_status(duplicates_response, 200)
    candidates = duplicates_response.json()
    assert candidates, "Expected at least one duplicate candidate"

    candidate = candidates[0]
    merge_response = await api_client.post(
        "/accounts/duplicates/merge",
        json={"candidate_id": candidate["candidate_id"]},
        headers=authenticated_headers,
    )
    assert_status(merge_response, 200)
    merge_payload = merge_response.json()
    assert merge_payload["status"] == "merged"
    assert Decimal(str(merge_payload["before_balance"])) == Decimal(str(merge_payload["after_balance"]))
    assert merge_payload["removed_transaction_ids"], "Duplicate merge should report removed IDs"

    refreshed_response = await api_client.get(
        "/accounts/duplicates/",
        params={"account_id": str(visible["id"])},
        headers=authenticated_headers,
    )
    assert_status(refreshed_response, 200)
    refreshed_ids = {c["candidate_id"] for c in refreshed_response.json()}
    assert candidate["candidate_id"] not in refreshed_ids, "Merged candidate must not resurface in the default listing."


@pytest.mark.asyncio
async def test_duplicate_candidate_dismiss(
    api_client: AsyncClient, authenticated_headers: dict[str, str], seeded_accounts: dict[str, dict[str, object]]
) -> None:
    """Dismissing a duplicate candidate hides it without deleting the underlying transactions."""
    visible = seeded_accounts["visible"]
    balancing = seeded_accounts["balancing"]

    payload = _transaction_payload(str(visible["id"]), str(balancing["id"]))
    payload["memo"] = "auto-duplicate-dismiss"
    first_response = await api_client.post("/transactions/", json=payload, headers=authenticated_headers)
    second_response = await api_client.post("/transactions/", json=payload, headers=authenticated_headers)
    assert_status(first_response, 201)
    assert_status(second_response, 201)

    duplicates_response = await api_client.get(
        "/accounts/duplicates/",
        params={"account_id": str(visible["id"])},
        headers=authenticated_headers,
    )
    assert_status(duplicates_response, 200)
    candidates = duplicates_response.json()
    assert candidates, "Expected at least one duplicate candidate"
    candidate_id = candidates[0]["candidate_id"]

    dismiss_response = await api_client.post(
        f"/accounts/duplicates/{candidate_id}/dismiss",
        headers=authenticated_headers,
    )
    assert_status(dismiss_response, 200)
    dismissed_payload = dismiss_response.json()
    assert dismissed_payload["status"] == "dismissed"
    assert len(dismissed_payload["matching_transaction_ids"]) == 2, (
        "Dismiss must not remove or touch the underlying transactions."
    )

    refreshed_response = await api_client.get(
        "/accounts/duplicates/",
        params={"account_id": str(visible["id"])},
        headers=authenticated_headers,
    )
    assert_status(refreshed_response, 200)
    refreshed_ids = {candidate["candidate_id"] for candidate in refreshed_response.json()}
    assert candidate_id not in refreshed_ids, "Dismissed candidate must not resurface in the default listing."


@pytest.mark.asyncio
async def test_duplicate_candidate_dismiss_missing_returns_404(
    api_client: AsyncClient, authenticated_headers: dict[str, str]
) -> None:
    """Dismissing a non-existent candidate returns 404."""
    dismiss_response = await api_client.post(
        "/accounts/duplicates/does-not-exist/dismiss",
        headers=authenticated_headers,
    )
    assert_status(dismiss_response, 404)
