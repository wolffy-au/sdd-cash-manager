Feature: Transaction management
  As an operator
  I want to record double-entry transactions between accounts
  So that both accounts' balances stay in balance

  # specs/004-transaction-management/spec.md User Story 1, FR-001

  Background:
    Given I am authenticated with the operator role
    And a source account named "Source Account" with currency "USD", category "Asset" and product type "Checking" and balance "1000.00"
    And a target account named "Target Account" with currency "USD", category "Asset" and product type "Checking" and balance "0.00"

  Scenario: Recording a transaction updates both accounts' balances
    When I record a transaction from the source to the target account for "150.00" with action "Transfer"
    Then the response status should be 201
    And the transaction should have one debit entry and one credit entry
    When I fetch the target account
    Then the fetched account balance should be "150.00"

  Scenario: Rejecting a transaction between the same account on both sides
    When I record a transaction from the source account to itself for "50.00" with action "Transfer"
    Then the response status should be 400
