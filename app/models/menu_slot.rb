class MenuSlot < ApplicationRecord
  belongs_to :menu
  belongs_to :meal

  validates :weekday, inclusion: { in: Weekday::NUMBERS }
  validates :meal_type, inclusion: { in: MealType::CODES }

  validate :meal_in_menu_household

  def date = menu.week.date_for(weekday)

  # Computed on read from the meal's current tags and preferences.
  def outside_preferred_days? = meal.outside_preferred_days?(weekday)

  def meal_type_mismatch? = !meal.tagged?(meal_type)

  private

  def meal_in_menu_household
    return unless menu && meal

    errors.add(:meal, :invalid) if meal.household_id != menu.household_id
  end
end
