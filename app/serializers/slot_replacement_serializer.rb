# A meal that can replace a slot's meal, from a SlotOptionsQuery::Replacement.
class SlotReplacementSerializer < ApplicationResource
  attribute(:id) { |replacement| replacement.meal.id }
  attribute(:name) { |replacement| replacement.meal.name }
  attributes :outside_preferred_days
end
