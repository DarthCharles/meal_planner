class Menu < ApplicationRecord
  belongs_to :household

  PEOPLE_COUNT = 1..100

  # Slots and the shopping list are deleted by the database with the menu.
  has_many :slots, class_name: "MenuSlot", inverse_of: :menu
  has_one :shopping_list

  validates :week_start, presence: true
  validate :week_starts_on_monday
  validates :people_count, numericality: { only_integer: true, in: PEOPLE_COUNT }

  scope :newest_first, -> { order(week_start: :desc) }
  # What MenuSerializer reads.
  scope :with_recipe_details, -> { preload(slots: { meal: Meal::RECIPE_DETAILS }) }
  # What ShoppingListCalculator reads.
  scope :with_shopping_rows, -> { preload(household: :household_ingredients, slots: { meal: { meal_ingredients: :ingredient } }) }
  # The shared list, its items, and their ingredients, in one query even when the
  # list is absent or empty.
  scope :with_shopping_list, -> { eager_load(shopping_list: { items: :ingredient }) }

  def week = Week.starting(week_start)

  private

  def week_starts_on_monday
    errors.add(:week_start, :not_monday) if week_start && week_start.cwday != 1
  end
end
