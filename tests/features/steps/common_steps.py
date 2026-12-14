"""Shared, reusable behave steps: authentication and generic response assertions."""

from behave import step

from sdd_cash_manager.lib.auth import Role, create_access_token

_ROLES_BY_NAME = {
    "viewer": Role.VIEWER,
    "operator": Role.OPERATOR,
    "admin": Role.ADMIN,
}


def _auth_headers(role: Role) -> dict[str, str]:
    token = create_access_token(subject="behave-suite", roles=[role])
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


@step("I am authenticated with the {role_name} role")
def step_authenticate_as(context, role_name: str) -> None:
    role = _ROLES_BY_NAME[role_name.strip().lower()]
    context.headers = _auth_headers(role)


@step("the response status should be {status_code:d}")
def step_check_status(context, status_code: int) -> None:
    assert context.response.status_code == status_code, (
        f"Expected status {status_code}, got {context.response.status_code}: {context.response.text}"
    )
