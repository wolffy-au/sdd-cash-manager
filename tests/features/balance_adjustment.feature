Feature: Manual balance adjustment
  As an operator
  I want to adjust an account to a target balance
  So that it matches a known external figure

  # specs/003-adjust-balance/spec.md FR-001-FR-004, FR-006

  Background:
    Given I am authenticated with the operator role
    And an account named "Adjustable Checking" with currency "USD", category "Asset" and product type "Checking"

  Scenario: Adjusting to a different target balance books a transaction
    When I adjust the account balance to "500.00" effective today
    Then the response status should be 201
    And the adjustment status should be "COMPLETED"
    And the adjustment should have a created transaction

  Scenario: Adjusting to the same target balance again records a zero-difference attempt
    Given I adjust the account balance to "500.00" effective today
    And the response status should be 201
    When I adjust the account balance to "500.00" effective today
    Then the response status should be 201
    And the adjustment status should be "ZERO_DIFFERENCE"
    And the adjustment should have no created transaction
