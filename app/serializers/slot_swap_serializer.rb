# A slot whose meal can swap with a slot's meal, from a SlotOptionsQuery::Swap.
class SlotSwapSerializer < ApplicationResource
  typelize :string
  attribute(:slot_id) { |swap| swap.slot.id }
  typelize weekday: CodeTypes::WEEKDAY
  attribute(:weekday) { |swap| Weekday.name_of(swap.slot.weekday) }
  typelize :string
  attribute(:date) { |swap| swap.slot.date }
  typelize meal_type: CodeTypes::MEAL_TYPE
  attribute(:meal_type) { |swap| swap.slot.meal_type }
  one :meal, resource: MealReferenceSerializer, source: proc { slot.meal }
  typelize outside_preferred_days: :boolean, current_meal_outside_preferred_days: :boolean
  attributes :outside_preferred_days, :current_meal_outside_preferred_days
end
