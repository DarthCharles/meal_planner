class MealPreferredWeekday < ApplicationRecord
  belongs_to :meal

  validates :weekday, inclusion: { in: Weekday::NUMBERS }
end
