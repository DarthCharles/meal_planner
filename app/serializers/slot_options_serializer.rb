# A SlotOptionsQuery result: meals that can replace the slot's meal, and
# slots whose meal can swap with it.
class SlotOptionsSerializer
  def self.call(options)
    {
      slot_id: options.slot.id,
      replacements: options.replacements.map { |replacement| replacement(replacement) },
      swaps: options.swaps.map { |swap| swap(swap) }
    }
  end

  def self.replacement(replacement)
    { id: replacement.meal.id, name: replacement.meal.name, outside_preferred_days: replacement.outside_preferred_days }
  end

  def self.swap(swap)
    slot = swap.slot
    {
      slot_id: slot.id,
      weekday: Weekday.name_of(slot.weekday),
      date: slot.date,
      meal_type: slot.meal_type,
      meal: { id: slot.meal.id, name: slot.meal.name },
      outside_preferred_days: swap.outside_preferred_days,
      current_meal_outside_preferred_days: swap.current_meal_outside_preferred_days
    }
  end
end
