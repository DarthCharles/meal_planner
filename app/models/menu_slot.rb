class MenuSlot < ApplicationRecord
  belongs_to :menu
  belongs_to :meal

  validates :weekday, inclusion: { in: Weekday::NUMBERS }
  validates :meal_type, inclusion: { in: MealType::CODES }

  def date = menu.week.date_for(weekday)

  # Computed on read from the meal's current tags and preferences (D6, D27).
  def outside_preferred_days? = meal.outside_preferred_days?(weekday)

  def meal_type_mismatch? = !meal.tagged?(meal_type)
end
