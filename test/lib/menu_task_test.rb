# frozen_string_literal: true

require "test_helper"
require "rake"

class MenuTaskTest < ActiveSupport::TestCase
  setup do
    Rails.application.load_tasks unless Rake::Task.task_defined?("menu:generate")
    create_generation_pool
  end

  test "menu:generate plans the week after today in the app time zone" do
    travel_to Time.utc(2026, 11, 16, 3) do # Monday in UTC, still Sunday in Mexico City
      Time.use_zone("America/Mexico_City") do
        assert_output("Household #{household.id}: created menu for 2026-11-16 – 2026-11-22\n") { run_task }
      end
      assert_equal [Date.new(2026, 11, 16)], Menu.pluck(:week_start)
      assert_equal 21, Menu.sole.slots.count

      Time.use_zone("UTC") { assert_output("Household #{household.id}: created menu for 2026-11-23 – 2026-11-29\n") { run_task } }
    end
  end

  test "menu:generate keeps a week that already has a menu" do
    travel_to Time.utc(2026, 11, 13, 12) do
      menu = create_menu(Date.new(2026, 11, 16), people_count: 3)
      assert_no_difference "MenuSlot.count" do
        assert_output("Household #{household.id}: a menu for 2026-11-16 – 2026-11-22 already exists; it was kept\n") { run_task }
      end
      assert_equal 3, menu.reload.people_count
    end
  end

  test "menu:generate skips soft-deleted households" do
    deleted = create_household(name: "Deleted household")
    create_generation_pool(breakfast: 1, lunch: 1, dinner: 1, household: deleted)

    travel_to Time.utc(2026, 11, 13, 12) do
      deleted.update!(deleted_at: Time.current)
      assert_output("Household #{household.id}: created menu for 2026-11-16 – 2026-11-22\n", "") { run_task }
    end

    assert_empty deleted.menus
    assert_equal household.id, Menu.sole.household_id
  end

  test "menu:generate reports a household failure and plans the others with their own defaults" do
    household.setting.update!(default_people_count: 2)
    failed = create_household(name: "No recipes")
    other = create_household(name: "Other recipes", people_count: 5)
    create_generation_pool(breakfast: 1, lunch: 1, dinner: 1, household: other)

    travel_to Time.utc(2026, 11, 13, 12) do
      output, errors = capture_io do
        error = assert_raises(ApplicationError) { run_task }
        assert_equal "insufficient_meals", error.code
      end
      assert_match(/Household #{failed.id}:.*insufficient_meals/, errors)
      assert_match(/Household #{other.id}: created menu/, output)
      assert_empty failed.menus
      assert_equal 2, household.menus.sole.people_count
      assert_equal 5, other.menus.sole.people_count
      assert_equal other.meals.ids.sort, other.menus.sole.slots.distinct.pluck(:meal_id).sort
    end
  end

  private

  # A Rake task runs once per process unless re-enabled.
  def run_task
    task = Rake::Task["menu:generate"]
    task.reenable
    task.invoke
  end
end
