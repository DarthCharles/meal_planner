# frozen_string_literal: true

require "test_helper"
require "minitest/mock"

class MenuGenerationServiceTest < ActiveSupport::TestCase
  include ActionCable::TestHelper

  WEEK = Week.starting(Date.new(2025, 3, 3))

  setup do
    create_generation_pool
  end

  test "creates a seven-day menu with 21 distinct meals when the pool allows" do
    menu = MenuGenerationService.new.call(week: WEEK)

    assert menu.persisted?
    assert menu.association(:slots).loaded?
    assert_equal WEEK.start, menu.week_start
    assert_equal 21, menu.slots.size
    assert_equal 21, menu.slots.map(&:meal_id).uniq.size
    assert_equal 21, menu.slots.map { |slot| [slot.weekday, slot.meal_type] }.uniq.size
    assert menu.slots.all? { |slot| slot.meal.tagged?(slot.meal_type) }
  end

  test "small pools repeat meals to complete a week" do
    Meal.delete_all
    create_generation_pool(breakfast: 1, lunch: 1, dinner: 1)
    menu = MenuGenerationService.new.call(week: WEEK)
    assert_equal 21, menu.slots.size
    assert_equal 3, menu.slots.map(&:meal_id).uniq.size
  end

  test "archived meals and meals without a type are never planned" do
    archived = Meal.tagged("lunch").first
    archived.archive!
    untyped = create_meal("Untyped")
    menu = MenuGenerationService.new.call(week: WEEK)
    assert_not_includes menu.slots.map(&:meal_id), archived.id
    assert_not_includes menu.slots.map(&:meal_id), untyped.id
  end

  test "replacing a week deletes its menu and list and broadcasts after commit" do
    existing = MenuGenerationService.new.call(week: WEEK, people_count: 4)
    list, item = save_checked_purchase(existing)

    stream = ShoppingListChannel.broadcasting_for(existing.id)
    replacement = nil
    messages = capture_broadcasts(stream) do
      Menu.transaction(requires_new: true) do
        replacement = MenuGenerationService.new.call(week: WEEK)
        assert_no_broadcasts stream
      end
    end

    assert_equal [{ "type" => "shopping_list_changed", "menu_id" => existing.id }], messages
    assert_equal [replacement.id], Menu.where(week_start: WEEK.start).pluck(:id)
    assert_equal 4, replacement.people_count
    assert_not ShoppingList.exists?(list.id)
    assert_not ShoppingListItem.exists?(item.id)
    assert_nil replacement.shopping_list
  end

  test "keeps an already planned week when replacement is not requested" do
    existing = MenuGenerationService.new.call(week: WEEK, people_count: 2)

    assert_no_difference ["Menu.count", "MenuSlot.count"] do
      assert_nil MenuGenerationService.new.call(week: WEEK, replace: false)
    end
    assert_equal 2, existing.reload.people_count
    assert_equal WEEK.following.start, MenuGenerationService.new.call(week: WEEK.following, replace: false).week_start
  end

  test "a new week takes the household default and explicit values override an existing week" do
    HouseholdSetting.current.update!(default_people_count: 2)
    assert_equal 2, MenuGenerationService.new.call(week: WEEK).people_count
    assert_equal 3, MenuGenerationService.new.call(week: WEEK, people_count: 3).people_count
    assert_equal 3, MenuGenerationService.new.call(week: WEEK).people_count
  end

  test "weekend meals never displace suitable weekday meals and Friday is included" do
    pizza, *others = Meal.tagged("lunch").to_a
    [5, 6, 7].each { |weekday| pizza.meal_preferred_weekdays.create!(weekday: weekday) }
    others.each { |meal| [1, 2, 3, 4].each { |weekday| meal.meal_preferred_weekdays.create!(weekday: weekday) } }

    menu = MenuGenerationService.new.call(week: WEEK)
    menu.slots.select { |slot| slot.meal_type == "lunch" }.each do |slot|
      assert_equal slot.weekday >= 5, slot.meal_id == pizza.id, "weekday #{slot.weekday}"
      assert_not slot.outside_preferred_days?
    end
  end

  test "slots outside preferred days are kept to a minimum and computed on read" do
    Meal.tagged("lunch").each { |meal| [5, 6, 7].each { |weekday| meal.meal_preferred_weekdays.create!(weekday: weekday) } }
    menu = MenuGenerationService.new.call(week: WEEK)
    outside = menu.slots.select(&:outside_preferred_days?)
    assert_equal [1, 2, 3, 4], outside.map(&:weekday).sort
    assert outside.all? { |slot| slot.meal_type == "lunch" }

    MealPreferredWeekday.delete_all
    assert_empty Menu.with_recipe_details.find(menu.id).slots.select(&:outside_preferred_days?)
  end

  test "global planning keeps an unrestricted meal for another meal time" do
    Meal.delete_all
    shared = create_meal("Shared", :breakfast, :lunch)
    create_meal("Breakfast", :breakfast)
    create_meal("Dinner", :dinner)
    menu = MenuGenerationService.new.call(week: WEEK)
    menu.slots.group_by(&:weekday).each_value do |slots|
      assert_equal shared.id, slots.find { |slot| slot.meal_type == "lunch" }.meal_id
      assert_equal 3, slots.map(&:meal_id).uniq.size
    end
  end

  test "an impossible schedule keeps the existing menu" do
    existing = MenuGenerationService.new.call(week: WEEK)
    MealMealType.where(meal_type: "lunch").delete_all
    assert_no_difference ["Menu.count", "MenuSlot.count"] do
      error = assert_raises(ApplicationError) { MenuGenerationService.new.call(week: WEEK) }
      assert_equal ["insufficient_meals", { meal_types: ["lunch"], available: 0 }], [error.code, error.details]
    end
    assert Menu.exists?(existing.id)
  end

  test "meals of nearby weeks give way to meals the library has not planned recently" do
    7.times { |index| create_meal("Extra lunch #{index}", :lunch) }
    lunch_ids = ->(menu) { menu.slots.select { |slot| slot.meal_type == "lunch" }.map(&:meal_id).sort }
    last_week = lunch_ids.call(MenuGenerationService.new(random: Random.new(1)).call(week: WEEK.preceding))
    this_week = lunch_ids.call(MenuGenerationService.new(random: Random.new(1)).call(week: WEEK))
    assert_equal 7, this_week.uniq.size
    assert_empty this_week & last_week
  end

  test "replacing a week counts its own meals as used, so the new plan differs where it can" do
    7.times { |index| create_meal("Extra lunch #{index}", :lunch) }
    lunch_ids = ->(menu) { menu.slots.select { |slot| slot.meal_type == "lunch" }.map(&:meal_id) }
    first = lunch_ids.call(MenuGenerationService.new(random: Random.new(1)).call(week: WEEK))
    second = lunch_ids.call(MenuGenerationService.new(random: Random.new(1)).call(week: WEEK))
    assert_empty first & second
  end

  test "persistence errors roll back a replacement" do
    existing = MenuGenerationService.new.call(week: WEEK)
    list, item = save_checked_purchase(existing)
    assert_no_broadcasts(ShoppingListChannel.broadcasting_for(existing.id)) do
      assert_no_difference ["Menu.count", "MenuSlot.count", "ShoppingList.count", "ShoppingListItem.count"] do
        Menu.stub(:with_recipe_details, -> { raise ActiveRecord::RecordNotFound }) do
          assert_raises(ActiveRecord::RecordNotFound) do
            # Use a savepoint so the test's outer transaction does not absorb the rollback.
            Menu.transaction(requires_new: true) { MenuGenerationService.new.call(week: WEEK) }
          end
        end
      end
    end
    assert Menu.exists?(existing.id)
    assert_equal list.id, item.reload.shopping_list_id
  end

  private

  def save_checked_purchase(menu)
    list = menu.create_shopping_list!(people_count: menu.people_count)
    item = list.items.create!(name: "Rice", shopping_category: "pantry", quantity: 100, unit: "g",
      status: "calculated", checked_at: Time.utc(2025, 3, 3, 12))
    [list, item]
  end
end
