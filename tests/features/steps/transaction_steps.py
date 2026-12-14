"""Step definitions for transaction_management.feature, wired to /transactions/."""

from decimal import Decimal

from behave import step


def _create_account(context, name: str, currency: str, category: str, product_type: str, balance: str) -> str:
    payload = {
        "name": name,
        "currency": currency,
        "accounting_category": category,
        "banking_product_type": product_type,
        "available_balance": balance,
    }
    response = context.client.post("/accounts/", json=payload, headers=context.headers)
    assert response.status_code == 201, response.text
    return response.json()["id"]


@step(
    'a source account named "{name}" with currency "{currency}", '
    'category "{category}" and product type "{product_type}" and balance "{balance}"'
)
def step_create_source_account(
    context, name: str, currency: str, category: str, product_type: str, balance: str
) -> None:
    context.source_account_id = _create_account(context, name, currency, category, product_type, balance)


@step(
    'a target account named "{name}" with currency "{currency}", '
    'category "{category}" and product type "{product_type}" and balance "{balance}"'
)
def step_create_target_account(
    context, name: str, currency: str, category: str, product_type: str, balance: str
) -> None:
    context.target_account_id = _create_account(context, name, currency, category, product_type, balance)


@step('I record a transaction from the source to the target account for "{amount}" with action "{action}"')
def step_record_transaction(context, amount: str, action: str) -> None:
    payload = {
        "transfer_from": context.source_account_id,
        "transfer_to": context.target_account_id,
        "action": action,
        "amount": amount,
        "currency": "USD",
    }
    context.response = context.client.post("/transactions/", json=payload, headers=context.headers)
    if context.response.status_code == 201:
        context.transaction_id = context.response.json()["transaction_id"]


@step('I record a transaction from the source account to itself for "{amount}" with action "{action}"')
def step_record_transaction_same_account(context, amount: str, action: str) -> None:
    payload = {
        "transfer_from": context.source_account_id,
        "transfer_to": context.source_account_id,
        "action": action,
        "amount": amount,
        "currency": "USD",
    }
    context.response = context.client.post("/transactions/", json=payload, headers=context.headers)


@step("the transaction should have one debit entry and one credit entry")
def step_check_entries(context) -> None:
    entries = context.response.json()["entries"]
    assert len(entries) == 2
    debit_entries = [e for e in entries if Decimal(str(e["debit_amount"])) != 0]
    credit_entries = [e for e in entries if Decimal(str(e["credit_amount"])) != 0]
    assert len(debit_entries) == 1
    assert len(credit_entries) == 1


@step("I fetch the target account")
def step_fetch_target_account(context) -> None:
    context.response = context.client.get(f"/accounts/{context.target_account_id}", headers=context.headers)


@step('the fetched account balance should be "{expected_balance}"')
def step_check_account_balance(context, expected_balance: str) -> None:
    actual = Decimal(str(context.response.json()["available_balance"]))
    assert actual == Decimal(expected_balance), f"Expected {expected_balance}, got {actual}"
