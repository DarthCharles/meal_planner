# One slot of a menu day with the meal that fills it. The two flags are
# computed from the meal's current tags and preferences.
class MenuSlotSerializer < ApplicationResource
  attributes :id, :meal_type
  attribute(:outside_preferred_days, &:outside_preferred_days?)
  attribute(:meal_type_mismatch, &:meal_type_mismatch?)
  one :meal, resource: MealSerializer
end
