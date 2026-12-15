# frozen_string_literal: true

# What may fill one slot of a saved menu, under the same MenuSlotRules that
# MenuSlotEditService enforces. `replacements` are meals for a replace, by
# name; `swaps` are the menu's other slots for a swap, Monday first. Read-only.
class SlotOptionsQuery
  Result = Data.define(:slot, :replacements, :swaps)
  # `outside_preferred_days`: the meal in this slot.
  Replacement = Data.define(:meal, :outside_preferred_days)
  # `outside_preferred_days`: the partner's meal in this slot;
  # `current_meal_outside_preferred_days`: this slot's meal in the partner.
  Swap = Data.define(:slot, :outside_preferred_days, :current_meal_outside_preferred_days)

  def call(household:, menu_id:, slot_id:)
    rules = MenuSlotRules.for(menu: household.menus.find_uuid!(menu_id))
    slot = rules.slot!(slot_id)
    Result.new(slot: slot, replacements: replacements(household: household, rules: rules, slot: slot), swaps: swaps(rules, slot))
  end

  private

  def replacements(household:, rules:, slot:)
    household.meals.active.tagged(slot.meal_type).with_tags.by_name
      .select { |meal| rules.replacement?(slot, meal) }
      .map { |meal| Replacement.new(meal: meal, outside_preferred_days: meal.outside_preferred_days?(slot.weekday)) }
  end

  def swaps(rules, slot)
    rules.sorted(rules.slots.select { |other| rules.swap?(slot, other) }).map do |other|
      Swap.new(
        slot: other,
        outside_preferred_days: other.meal.outside_preferred_days?(slot.weekday),
        current_meal_outside_preferred_days: slot.meal.outside_preferred_days?(other.weekday)
      )
    end
  end
end
