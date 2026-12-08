class MealMealType < ApplicationRecord
  belongs_to :meal

  validates :meal_type, inclusion: { in: MealType::CODES }
end
