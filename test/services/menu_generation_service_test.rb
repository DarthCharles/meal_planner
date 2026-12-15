# frozen_string_literal: true

require "test_helper"
require "minitest/mock"

class MenuGenerationServiceTest < ActiveSupport::TestCase
  include ActionCable::TestHelper

  TODAY = Date.new(2025, 2, 26)
  WEEK = Week.starting(Date.new(2025, 3, 3))

  setup do
    create_generation_pool
  end

  test "creates a seven-day menu with 21 distinct meals when the pool allows" do
    menu = create

    assert menu.persisted?
    assert menu.association(:slots).loaded?
    assert_equal WEEK.start, menu.week_start
    assert_equal 21, menu.slots.size
    assert_equal 21, menu.slots.map(&:meal_id).uniq.size
    assert_equal 21, menu.slots.map { |slot| [slot.weekday, slot.meal_type] }.uniq.size
    assert menu.slots.all? { |slot| slot.meal.tagged?(slot.meal_type) }
  end

  test "plans any Monday from the week containing yesterday on" do
    wednesday = Date.new(2025, 3, 5)
    assert_field_rejected(:week_start, :not_monday) { create(week_start: wednesday, today: TODAY) }

    # On Monday 10 March, a client still on Sunday 9 March may plan its own week.
    assert_equal Date.new(2025, 3, 3), create(week_start: Date.new(2025, 3, 3), today: Date.new(2025, 3, 10)).week_start
    assert_field_rejected(:week_start, :too_early) { create(week_start: Date.new(2025, 2, 24), today: Date.new(2025, 3, 10)) }
    assert_equal Week.containing(Date.new(2025, 3, 9)), MenuGenerationService.earliest_week(today: Date.new(2025, 3, 10))
  end

  test "creating a week that has a menu returns its id and changes nothing" do
    existing = create(people_count: 2)
    assert_no_difference ["Menu.count", "MenuSlot.count"] do
      error = assert_raises(ApplicationError) { create(people_count: 3) }
      assert_equal ["menu_exists", :conflict, { menu_id: existing.id }], [error.code, error.kind, error.details]
    end
    assert_equal 2, existing.reload.people_count
  end

  test "a new menu takes the household default unless the request sets a people count" do
    household.setting.update!(default_people_count: 2)
    assert_equal 2, create.people_count
    assert_equal 3, create(week_start: WEEK.following.start, people_count: 3).people_count
  end

  test "small pools repeat meals to complete a week" do
    Meal.delete_all
    create_generation_pool(breakfast: 1, lunch: 1, dinner: 1)
    menu = create
    assert_equal 21, menu.slots.size
    assert_equal 3, menu.slots.map(&:meal_id).uniq.size
  end

  test "archived meals and meals without a type are never planned" do
    archived = Meal.tagged("lunch").first
    archived.archive!
    untyped = create_meal("Untyped")
    menu = create
    assert_not_includes menu.slots.map(&:meal_id), archived.id
    assert_not_includes menu.slots.map(&:meal_id), untyped.id
  end

  test "regenerating keeps the menu, its people count, and its shopping list, and broadcasts after commit" do
    existing = create(people_count: 4)
    list, item = save_checked_purchase(existing)
    stream = ShoppingListChannel.broadcasting_for(existing.id)

    regenerated = nil
    messages = capture_broadcasts(stream) do
      Menu.transaction(requires_new: true) do
        regenerated = MenuGenerationService.new.regenerate(household: household, menu_id: existing.id, date: TODAY)
        assert_no_broadcasts stream
      end
    end

    assert_equal [{ "type" => "menu_changed", "menu_id" => existing.id }], messages
    assert_equal [existing.id, 4, 21], [regenerated.id, regenerated.people_count, regenerated.slots.size]
    assert_equal [existing.id], Menu.where(week_start: WEEK.start).pluck(:id)
    assert_equal list.id, item.reload.shopping_list_id
    assert_equal 6, MenuGenerationService.new.regenerate(household: household, menu_id: existing.id, date: TODAY, people_count: 6).people_count
  end

  test "regenerating counts the menu's own meals as used, so the new plan differs where it can" do
    7.times { |index| create_meal("Extra lunch #{index}", :lunch) }
    lunch_ids = ->(menu) { menu.slots.select { |slot| slot.meal_type == "lunch" }.map(&:meal_id) }
    menu = create(random: Random.new(1))
    regenerated = MenuGenerationService.new(random: Random.new(1)).regenerate(household: household, menu_id: menu.id, date: TODAY)
    assert_empty lunch_ids.call(menu) & lunch_ids.call(regenerated)
  end

  test "regenerating refuses past weeks and missing menus" do
    menu = create
    error = assert_raises(ApplicationError) { MenuGenerationService.new.regenerate(household: household, menu_id: menu.id, date: WEEK.end_date + 1) }
    assert_equal ["menu_in_past", :conflict], [error.code, error.kind]
    assert_equal menu.id, MenuGenerationService.new.regenerate(household: household, menu_id: menu.id, date: WEEK.end_date).id

    error = assert_raises(ApplicationError) { MenuGenerationService.new.regenerate(household: household, menu_id: SecureRandom.uuid_v7, date: TODAY) }
    assert_equal "menu_not_found", error.code
  end

  test "a failure while writing new slots keeps the old ones and sends nothing" do
    menu = create
    slot_ids = menu.slots.map(&:id).sort
    broken = [WeeklySchedulePlanner::Slot.new(weekday: 1, meal_type: "lunch", meal_id: SecureRandom.uuid_v7)]
    planner = Struct.new(:call).new(broken)

    assert_no_broadcasts(ShoppingListChannel.broadcasting_for(menu.id)) do
      WeeklySchedulePlanner.stub(:new, ->(*_args, **_options) { planner }) do
        assert_raises(ActiveRecord::RecordInvalid) do
          # A savepoint, so the test's own transaction does not absorb the rollback.
          Menu.transaction(requires_new: true) { MenuGenerationService.new.regenerate(household: household, menu_id: menu.id, date: TODAY) }
        end
      end
    end
    assert_equal slot_ids, MenuSlot.where(menu_id: menu.id).pluck(:id).sort
  end

  test "weekend meals never displace suitable weekday meals and Friday is included" do
    pizza, *others = Meal.tagged("lunch").to_a
    [5, 6, 7].each { |weekday| pizza.meal_preferred_weekdays.create!(weekday: weekday) }
    others.each { |meal| [1, 2, 3, 4].each { |weekday| meal.meal_preferred_weekdays.create!(weekday: weekday) } }

    create.slots.select { |slot| slot.meal_type == "lunch" }.each do |slot|
      assert_equal slot.weekday >= 5, slot.meal_id == pizza.id, "weekday #{slot.weekday}"
      assert_not slot.outside_preferred_days?
    end
  end

  test "slots outside preferred days are kept to a minimum and computed on read" do
    Meal.tagged("lunch").each { |meal| [5, 6, 7].each { |weekday| meal.meal_preferred_weekdays.create!(weekday: weekday) } }
    menu = create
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
    create.slots.group_by(&:weekday).each_value do |slots|
      assert_equal shared.id, slots.find { |slot| slot.meal_type == "lunch" }.meal_id
      assert_equal 3, slots.map(&:meal_id).uniq.size
    end
  end

  test "an impossible schedule creates nothing and keeps a menu being regenerated" do
    existing = create
    MealMealType.where(meal_type: "lunch").delete_all
    assert_no_difference ["Menu.count", "MenuSlot.count"] do
      [-> { create(week_start: WEEK.following.start) },
        -> { MenuGenerationService.new.regenerate(household: household, menu_id: existing.id, date: TODAY) }].each do |attempt|
        error = assert_raises(ApplicationError) { attempt.call }
        assert_equal ["insufficient_meals", { meal_types: ["lunch"], available: 0 }], [error.code, error.details]
      end
    end
  end

  test "meals of nearby weeks give way to meals the library has not planned recently" do
    7.times { |index| create_meal("Extra lunch #{index}", :lunch) }
    lunch_ids = ->(menu) { menu.slots.select { |slot| slot.meal_type == "lunch" }.map(&:meal_id).sort }
    last_week = lunch_ids.call(create(week_start: WEEK.preceding.start, random: Random.new(1)))
    this_week = lunch_ids.call(create(random: Random.new(1)))
    assert_equal 7, this_week.uniq.size
    assert_empty this_week & last_week
  end

  private

  def create(week_start: WEEK.start, today: TODAY, random: Random.new, **options)
    MenuGenerationService.new(random: random).create(household: household, week_start: week_start, today: today, **options)
  end

  def assert_field_rejected(field, code)
    error = assert_raises(ApplicationError) { yield }
    assert_equal({ field.to_s => [{ code: code.to_s }] }, error.fields)
  end

  def save_checked_purchase(menu)
    list = menu.create_shopping_list!(people_count: menu.people_count)
    item = list.items.create!(name: "Rice", shopping_category: "pantry", quantity: 100, unit: "g",
      status: "calculated", checked_at: Time.utc(2025, 3, 3, 12))
    [list, item]
  end
end
