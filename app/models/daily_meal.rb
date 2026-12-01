class DailyMeal < ApplicationRecord
  belongs_to :meal
  belongs_to :day
  belongs_to :meal_type, optional: true
end
