"""Step definitions for account_management.feature, wired to /accounts/."""

from behave import step


@step(
    'I create an account named "{name}" with currency "{currency}", '
    'category "{category}" and product type "{product_type}"'
)
def step_create_account(context, name: str, currency: str, category: str, product_type: str) -> None:
    payload = {
        "name": name,
        "currency": currency,
        "accounting_category": category,
        "banking_product_type": product_type,
    }
    context.response = context.client.post("/accounts/", json=payload, headers=context.headers)
    if context.response.status_code == 201:
        context.account_id = context.response.json()["id"]


@step("I fetch the account by its id")
def step_fetch_account(context) -> None:
    context.response = context.client.get(f"/accounts/{context.account_id}", headers=context.headers)


@step('the fetched account name should be "{expected_name}"')
def step_check_account_name(context, expected_name: str) -> None:
    assert context.response.json()["name"] == expected_name
