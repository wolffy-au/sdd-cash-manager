Feature: Reconcile window
  As an operator
  I want to select uncleared transactions against a statement balance
  So that the reconciliation Difference reaches zero

  # specs/005-add-reconcile-window/spec.md FR-002-FR-005, User Story 1

  Background:
    Given I am authenticated with the operator role
    And a source account named "Checking" with currency "USD", category "Asset" and product type "Checking" and balance "1000.00"
    And a target account named "Savings" with currency "USD", category "Asset" and product type "Savings" and balance "0.00"
    And I record a transaction from the source to the target account for "45.00" with action "Transfer"
    And the response status should be 201
    And that transaction is marked completed and uncleared

  Scenario: Selecting the matching transaction drives the difference to zero
    Given I open a reconciliation session for today with ending balance "45.00"
    Then the session difference should be "45.00"
    When I list the unreconciled transactions
    Then the unreconciled list should include the recorded transaction
    When I select the recorded transaction into the reconciliation session
    Then the response status should be 200
    And the session difference should now be "0.00"
