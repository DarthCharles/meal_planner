# frozen_string_literal: true

require "test_helper"

class MenuSlotEditServiceTest < ActiveSupport::TestCase
  include ActionCable::TestHelper

  setup do
    @menu = create_menu(Date.new(2026, 11, 16))
    @rice = create_meal("Rice", :breakfast, :lunch)
    @soup = create_meal("Soup", :breakfast, :lunch)
    @lunch = schedule_meal(@menu, @rice, weekday: :monday, meal_type: :lunch)
    @breakfast = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
  end

  test "a swap exchanges meals, keeps slot types, and broadcasts after commit" do
    assert_broadcasts(ShoppingListChannel.broadcasting_for(@menu.id), 1) do
      menu = swap(@lunch, @breakfast)
      assert menu.association(:slots).loaded?
    end
    assert_equal [[@soup.id, "lunch"], [@rice.id, "breakfast"]],
      [@lunch.reload, @breakfast.reload].map { |slot| [slot.meal_id, slot.meal_type] }
  end

  test "a swap finds both slots before checking either for staleness" do
    elsewhere = schedule_meal(create_menu(Date.new(2026, 11, 23)), @soup, weekday: :tuesday, meal_type: :breakfast)
    error = assert_rejected(:slot_not_found, :not_found) do
      swap(@lunch, elsewhere, expected: [@soup.id, @soup.id])
    end
    assert_equal({ slot_id: elsewhere.id }, error.details)

    assert_rejected(:menu_not_found, :not_found) do
      MenuSlotEditService.new.swap(household: household, menu_id: "1", a: ref(@lunch), b: ref(@breakfast))
    end
  end

  test "stale checks run before rule checks and report the slot's meal" do
    error = assert_rejected(:stale_slot, :conflict) { swap(@lunch, @lunch, expected: [@rice.id, @soup.id]) }
    assert_equal({ slot_id: @lunch.id, meal_id: @rice.id }, error.details)
    assert_original_meals
  end

  test "a swap needs different slots, days, and meals" do
    assert_equal({ reason: :same_slot }, assert_rejected(:invalid_swap) { swap(@lunch, @lunch) }.details)

    same_day = schedule_meal(@menu, @soup, weekday: :monday, meal_type: :breakfast)
    assert_equal({ reason: :same_day }, assert_rejected(:invalid_swap) { swap(@lunch, same_day) }.details)

    @breakfast.update!(meal: @rice)
    assert_equal({ reason: :same_meal }, assert_rejected(:invalid_swap) { swap(@lunch, @breakfast) }.details)
  end

  test "each meal must be tagged for the other slot's type" do
    MealMealType.where(meal: @rice, meal_type: "breakfast").delete_all
    error = assert_rejected(:incompatible_meal_type) { swap(@lunch, @breakfast) }
    assert_equal({ slot_id: @breakfast.id, meal_id: @rice.id, meal_type: "breakfast" }, error.details)
    assert_original_meals
  end

  test "neither day may then hold a meal twice" do
    monday_extra = schedule_meal(@menu, @soup, weekday: :monday, meal_type: :breakfast)
    tuesday_extra = schedule_meal(@menu, @rice, weekday: :tuesday, meal_type: :lunch)

    assert_rejected(:duplicate_daily_meal) { swap(@lunch, @breakfast) }
    monday_extra.destroy!
    assert_rejected(:duplicate_daily_meal) { swap(@lunch, @breakfast) }
    assert_original_meals
    assert_equal @rice.id, tuesday_extra.reload.meal_id
  end

  test "archived meals in the menu move, and preferred days never block a swap" do
    @soup.archive!
    @rice.meal_preferred_weekdays.create!(weekday: 1)
    swap(@lunch, @breakfast)
    assert_equal [@soup.id, @rice.id], [@lunch.reload.meal_id, @breakfast.reload.meal_id]
  end

  test "a replace puts an unused meal into the slot and broadcasts after commit" do
    pasta = create_meal("Pasta", :lunch, preferred_days: [:sunday])
    assert_broadcasts(ShoppingListChannel.broadcasting_for(@menu.id), 1) { replace(@lunch, pasta) }
    assert_equal [pasta.id, 1, "lunch"], @lunch.reload.values_at(:meal_id, :weekday, :meal_type)
  end

  test "a replace checks the meal: exists, active, tagged, then unused in the menu" do
    assert_field_rejected(:meal_id, :not_found) { replace(@lunch, SecureRandom.uuid_v7) }
    assert_field_rejected(:meal_id, :not_found) { replace(@lunch, 1) }
    assert_field_rejected(:meal_id, :archived) { replace(@lunch, create_meal("Old", :lunch).tap(&:archive!)) }

    error = assert_rejected(:incompatible_meal_type) { replace(@lunch, create_meal("Pancakes", :breakfast)) }
    assert_equal "lunch", error.details[:meal_type]

    # Soup is not on Monday, but it is elsewhere in the week.
    error = assert_rejected(:meal_already_scheduled, :conflict) { replace(@lunch, @soup) }
    assert_equal({ slot_ids: [@breakfast.id] }, error.details)
    assert_original_meals
  end

  test "a replace refuses a stale expected meal before checking the new one" do
    assert_rejected(:stale_slot, :conflict) { replace(@lunch, @soup, expected: @soup.id) }
    assert_rejected(:stale_slot, :conflict) { replace(@lunch, @soup, expected: nil) }
  end

  private

  def ref(slot, expected = slot.meal_id) = { id: slot.id, expected_meal_id: expected }

  def swap(a, b, expected: [a.meal_id, b.meal_id])
    MenuSlotEditService.new.swap(household: household, menu_id: @menu.id, a: ref(a, expected[0]), b: ref(b, expected[1]))
  end

  def replace(slot, meal, expected: slot.meal_id)
    meal_id = meal.is_a?(Meal) ? meal.id : meal
    MenuSlotEditService.new.replace(household: household, menu_id: @menu.id, slot_id: slot.id, expected_meal_id: expected, meal_id: meal_id)
  end

  def assert_rejected(code, kind = :invalid, &)
    error = nil
    assert_no_broadcasts(ShoppingListChannel.broadcasting_for(@menu.id)) { error = assert_raises(ApplicationError, &) }
    assert_equal [code.to_s, kind], [error.code, error.kind]
    error
  end

  def assert_field_rejected(field, code, &)
    error = assert_rejected(:validation_failed, &)
    assert_equal [code.to_s], error.fields.fetch(field.to_s).pluck(:code)
  end

  def assert_original_meals
    assert_equal [@rice.id, @soup.id], [@lunch.reload.meal_id, @breakfast.reload.meal_id]
  end
end
