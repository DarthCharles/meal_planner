# One slot of a menu day with the meal that fills it. The two flags are
# computed from the meal's current tags and preferences (D6, D27).
class MenuSlotSerializer
  def self.call(slot)
    {
      id: slot.id,
      meal_type: slot.meal_type,
      outside_preferred_days: slot.outside_preferred_days?,
      meal_type_mismatch: slot.meal_type_mismatch?,
      meal: MealSerializer.call(slot.meal)
    }
  end
end
