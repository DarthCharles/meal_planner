# One slot of a menu day with the meal that fills it. The two flags are
# computed from the meal's current tags and preferences.
class MenuSlotSerializer < ApplicationResource
  typelize meal_type: CodeTypes::MEAL_TYPE
  attributes :id, :meal_type
  typelize :boolean
  attribute(:outside_preferred_days, &:outside_preferred_days?)
  typelize :boolean
  attribute(:meal_type_mismatch, &:meal_type_mismatch?)
  one :meal, resource: MealSerializer
end
