# The current membership's household and role as returned by GET /me.
class HouseholdSummarySerializer < ApplicationResource
  typelize :string
  attribute(:id) { |membership| membership.household.id }
  typelize :string
  attribute(:name) { |membership| membership.household.name }
  typelize role: '"owner" | "member"'
  attributes :role
end
