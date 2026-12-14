Feature: Account management
  As an operator
  I want to create and retrieve financial accounts through the API
  So that the ledger has well-formed accounts to post transactions against

  # specs/001-account-management/spec.md FR-001, FR-002, Input Validation

  Scenario: Create an account and retrieve it by id
    Given I am authenticated with the operator role
    When I create an account named "Primary Checking" with currency "USD", category "Asset" and product type "Checking"
    Then the response status should be 201
    When I fetch the account by its id
    Then the response status should be 200
    And the fetched account name should be "Primary Checking"

  # Field-level validation failures return FastAPI's default 422, not 400
  # (contracts/public_api.md §Error Handling).
  Scenario: Reject an account name containing disallowed characters
    Given I am authenticated with the operator role
    When I create an account named "Bad;Name" with currency "USD", category "Asset" and product type "Checking"
    Then the response status should be 422
