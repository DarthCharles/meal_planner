require "test_helper"

class MenuMealAssignmentServiceTest < ActiveSupport::TestCase
  setup do
    @menu = Menu.create!(from: Time.utc(2026, 11, 16), to: Time.utc(2026, 11, 22))
    @monday = @menu.days.create!(weekday: Weekday.find_or_create_by!(name: "monday"))
    @tuesday = @menu.days.create!(weekday: Weekday.find_or_create_by!(name: "tuesday"))
    @rice = create_meal("Rice", "breakfast", "lunch")
    @soup = create_meal("Soup", "breakfast", "lunch")
    @lunch = @monday.daily_meals.create!(meal: @rice, meal_type: MealType.lunch)
    @breakfast = @tuesday.daily_meals.create!(meal: @soup, meal_type: MealType.breakfast)
  end

  test "checks compatibility in both directions before updating a swap" do
    @rice.meal_types = [MealType.find_by!(description: "lunch")]

    assert_rejected :incompatible_meal_type, edit(@lunch, @soup), edit(@breakfast, @rice)
    assert_original_meals
  end

  test "checks untouched slots on each destination day for duplicates" do
    monday_extra = @monday.daily_meals.create!(meal: @soup, meal_type: MealType.breakfast)
    tuesday_extra = @tuesday.daily_meals.create!(meal: @rice, meal_type: MealType.lunch)
    swap = [edit(@lunch, @soup), edit(@breakfast, @rice)]

    assert_rejected :duplicate_daily_meal, *swap
    assert_original_meals
    monday_extra.destroy!

    assert_rejected :duplicate_daily_meal, *swap
    assert_original_meals
    assert_equal @rice.id, tuesday_extra.reload.meal_id
  end

  test "requires two-entry requests to exchange different meals across days" do
    same_day = @monday.daily_meals.create!(meal: @soup, meal_type: MealType.breakfast)
    assert_rejected :invalid_swap, edit(@lunch, @soup), edit(same_day, @rice)
    same_day.destroy!

    replacement = create_meal("Pasta", "lunch")
    assert_rejected :invalid_swap, edit(@lunch, replacement), edit(@breakfast, @rice)
    assert_original_meals

    @breakfast.update!(meal: @rice)
    assert_rejected :invalid_swap, edit(@lunch, @rice), edit(@breakfast, @rice)
  end

  test "rejects a single-entry replacement that bypasses the unused-meal rule" do
    assert_rejected :invalid_payload, edit(@lunch, @soup)
    assert_original_meals
  end

  test "an assignment without a saved type does not allow a replacement" do
    @lunch.update!(meal_type: nil)
    pasta = create_meal("Pasta", "lunch")

    error = assert_raises(MenuMealAssignmentService::Error) do
      MenuMealAssignmentService.new.replace_with_unused_meal(
        menu_id: @menu.id, assignment_id: @lunch.id, expected_meal_id: @rice.id, meal_id: pasta.id
      )
    end
    assert_equal :unassigned_slot, error.code
    assert_original_meals
  end

  private

  def create_meal(name, *types)
    meal = Meal.create!(name: name, description: "Recipe", servings: 1)
    meal.meal_types = types.map { |type| MealType.find_or_create_by!(description: type) }
    meal
  end

  def edit(slot, meal)
    { "assignment_id" => slot.id, "expected_meal_id" => slot.meal_id, "meal_id" => meal.id }
  end

  def assert_rejected(code, *assignments)
    error = assert_raises(MenuMealAssignmentService::Error) do
      MenuMealAssignmentService.new.call(menu_id: @menu.id, assignments: assignments)
    end
    assert_equal code, error.code
    assert_equal :unprocessable_entity, error.status
  end

  def assert_original_meals
    assert_equal [@rice.id, @soup.id], [@lunch.reload.meal_id, @breakfast.reload.meal_id]
  end
end
