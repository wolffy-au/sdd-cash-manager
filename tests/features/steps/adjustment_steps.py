"""Step definitions for balance_adjustment.feature, wired to /accounts/{id}/adjust-balance."""

from datetime import date

from behave import step


@step('an account named "{name}" with currency "{currency}", category "{category}" and product type "{product_type}"')
def step_create_seed_account(context, name: str, currency: str, category: str, product_type: str) -> None:
    payload = {
        "name": name,
        "currency": currency,
        "accounting_category": category,
        "banking_product_type": product_type,
    }
    response = context.client.post("/accounts/", json=payload, headers=context.headers)
    assert response.status_code == 201, response.text
    context.account_id = response.json()["id"]


@step('I adjust the account balance to "{target_balance}" effective today')
def step_adjust_balance(context, target_balance: str) -> None:
    payload = {
        "target_balance": target_balance,
        "effective_date": date.today().isoformat(),
        "submitted_by_user_id": "behave-suite",
    }
    context.response = context.client.post(
        f"/accounts/{context.account_id}/adjust-balance", json=payload, headers=context.headers
    )


@step('the adjustment status should be "{expected_status}"')
def step_check_adjustment_status(context, expected_status: str) -> None:
    assert context.response.json()["status"] == expected_status


@step("the adjustment should have a created transaction")
def step_check_has_transaction(context) -> None:
    assert context.response.json()["created_transaction_id"] is not None


@step("the adjustment should have no created transaction")
def step_check_no_transaction(context) -> None:
    assert context.response.json()["created_transaction_id"] is None
