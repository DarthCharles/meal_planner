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

  def as_json(_options = nil)
    slots_by_weekday = slots.group_by(&:weekday)
    {
      id: id,
      week_start: week_start,
      week_end: week.end_date,
      people_count: people_count,
      created_at: created_at&.utc,
      days: Weekday::NUMBERS.map do |weekday|
        {
          weekday: Weekday.name_of(weekday),
          date: week.date_for(weekday),
          meals: slots_by_weekday.fetch(weekday, []).sort_by { |slot| MealType.position(slot.meal_type) }.map(&:as_json)
        }
      end
    }
  end

  def summary_json = { id: id, week_start: week_start, week_end: week.end_date, people_count: people_count }

  private

  def week_starts_on_monday
    errors.add(:week_start, :not_monday) if week_start && week_start.cwday != 1
  end
end
