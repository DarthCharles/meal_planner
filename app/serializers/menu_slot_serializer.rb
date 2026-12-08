# The slot's meal with the slot's fields, as a menu day lists it. The two flags
# are computed from the meal's current tags and preferences (D6, D27).
class MenuSlotSerializer
  def self.call(slot)
    MealSerializer.call(slot.meal).merge(
      assignment_id: slot.id,
      meal_type: slot.meal_type,
      outside_preferred_days: slot.outside_preferred_days?,
      meal_type_mismatch: slot.meal_type_mismatch?
    )
  end
end
