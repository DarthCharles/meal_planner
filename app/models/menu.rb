class Menu < ApplicationRecord
  PEOPLE_COUNT = 1..100

  # Slots and the shopping list are deleted by the database with the menu.
  has_many :slots, class_name: "MenuSlot", inverse_of: :menu
  has_one :shopping_list

  validates :week_start, presence: true
  validate :week_starts_on_monday
  validates :people_count, numericality: { only_integer: true, in: PEOPLE_COUNT }

  scope :newest_first, -> { order(week_start: :desc) }
  scope :with_recipe_details, -> { preload(slots: { meal: Meal::RECIPE_DETAILS }) }

  def week = Week.starting(week_start)

  private

  def week_starts_on_monday
    errors.add(:week_start, :not_monday) if week_start && week_start.cwday != 1
  end
end
