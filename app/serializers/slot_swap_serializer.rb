# A slot whose meal can swap with a slot's meal, from a SlotOptionsQuery::Swap.
class SlotSwapSerializer < ApplicationResource
  attribute(:slot_id) { |swap| swap.slot.id }
  attribute(:weekday) { |swap| Weekday.name_of(swap.slot.weekday) }
  attribute(:date) { |swap| swap.slot.date }
  attribute(:meal_type) { |swap| swap.slot.meal_type }
  one :meal, resource: MealReferenceSerializer, source: proc { slot.meal }
  attributes :outside_preferred_days, :current_meal_outside_preferred_days
end
