require "test_helper"

class SampleMenuSeedTest < ActiveSupport::TestCase
  test "seeding fills new sample days and preserves edited days" do
    travel_to Time.utc(2026, 11, 30, 12)
    from = Date.current.beginning_of_week.in_time_zone
    menu = Menu.create!(from: from, to: (from + 6.days).end_of_day)
    monday = Weekday.find_or_create_by!(name: "monday")
    lunch = MealType.find_or_create_by!(description: "lunch") { |type| type.schedule_order = 20 }
    replacement = Meal.create!(name: "Replacement lunch", description: "Recipe", servings: 1, meal_types: [lunch])
    day = menu.days.create!(weekday: monday)
    assignment = day.daily_meals.create!(meal: replacement, meal_type: lunch)

    Rails.application.load_seed

    assert_equal [[assignment.id, replacement.id, lunch.id]], day.daily_meals.reload.pluck(:id, :meal_id, :meal_type_id)
    tuesday = menu.days.find_by!(weekday: Weekday.find_by!(name: "tuesday"))
    assert_equal %w[breakfast dinner lunch],
      tuesday.daily_meals.includes(:meal_type).map { |slot| slot.meal_type.description }.sort
  end
end
