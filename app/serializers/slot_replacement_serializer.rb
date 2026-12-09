# A meal that can replace a slot's meal, from a SlotOptionsQuery::Replacement.
class SlotReplacementSerializer < ApplicationResource
  typelize :string
  attribute(:id) { |replacement| replacement.meal.id }
  typelize :string
  attribute(:name) { |replacement| replacement.meal.name }
  typelize outside_preferred_days: :boolean
  attributes :outside_preferred_days
end
