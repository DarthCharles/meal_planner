require "test_helper"

class MenuMealAssignmentServiceTest < ActiveSupport::TestCase
  setup do
    @menu = create_menu(Date.new(2026, 11, 16))
    @rice = create_meal("Rice", :breakfast, :lunch)
    @soup = create_meal("Soup", :breakfast, :lunch)
    @lunch = schedule_meal(@menu, @rice, weekday: :monday, meal_type: :lunch)
    @breakfast = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
  end

  test "checks compatibility in both directions before updating a swap" do
    MealMealType.where(meal: @rice, meal_type: "breakfast").delete_all
    assert_rejected :incompatible_meal_type, edit(@lunch, @soup), edit(@breakfast, @rice)
    assert_original_meals
  end

  test "checks untouched slots on each destination day for duplicates" do
    monday_extra = schedule_meal(@menu, @soup, weekday: :monday, meal_type: :breakfast)
    tuesday_extra = schedule_meal(@menu, @rice, weekday: :tuesday, meal_type: :lunch)
    swap = [edit(@lunch, @soup), edit(@breakfast, @rice)]

    assert_rejected :duplicate_daily_meal, *swap
    monday_extra.destroy!
    assert_rejected :duplicate_daily_meal, *swap
    assert_original_meals
    assert_equal @rice.id, tuesday_extra.reload.meal_id
  end

  test "requires two-entry requests to exchange different meals across days" do
    same_day = schedule_meal(@menu, @soup, weekday: :monday, meal_type: :breakfast)
    assert_rejected :invalid_swap, edit(@lunch, @soup), edit(same_day, @rice)
    same_day.destroy!

    assert_rejected :invalid_swap, edit(@lunch, create_meal("Pasta", :lunch)), edit(@breakfast, @rice)
    assert_original_meals

    @breakfast.update!(meal: @rice)
    assert_rejected :invalid_swap, edit(@lunch, @rice), edit(@breakfast, @rice)
  end

  test "rejects a single-entry replacement that bypasses the unused-meal rule" do
    assert_rejected :invalid_payload, edit(@lunch, @soup)
    assert_original_meals
  end

  private

  def edit(slot, meal)
    { "assignment_id" => slot.id, "expected_meal_id" => slot.meal_id, "meal_id" => meal.id }
  end

  def assert_rejected(code, *assignments)
    error = assert_raises(MenuMealAssignmentService::Error) do
      MenuMealAssignmentService.new.call(menu_id: @menu.id, assignments: assignments)
    end
    assert_equal code, error.code
    assert_equal :unprocessable_content, error.status
  end

  def assert_original_meals
    assert_equal [@rice.id, @soup.id], [@lunch.reload.meal_id, @breakfast.reload.meal_id]
  end
end
