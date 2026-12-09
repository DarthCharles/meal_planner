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
        assert_output("Created menu for 2026-11-16 – 2026-11-22\n") { run_task }
      end
      assert_equal [Date.new(2026, 11, 16)], Menu.pluck(:week_start)
      assert_equal 21, Menu.sole.slots.count

      Time.use_zone("UTC") { assert_output("Created menu for 2026-11-23 – 2026-11-29\n") { run_task } }
    end
  end

  test "menu:generate keeps a week that already has a menu" do
    travel_to Time.utc(2026, 11, 13, 12) do
      menu = create_menu(Date.new(2026, 11, 16), people_count: 3)
      assert_no_difference "MenuSlot.count" do
        assert_output("A menu for 2026-11-16 – 2026-11-22 already exists; it was kept\n") { run_task }
      end
      assert_equal 3, menu.reload.people_count
    end
  end

  test "menu:generate fails on any other rejection" do
    Meal.where("name LIKE 'dinner %'").find_each(&:archive!)
    travel_to Time.utc(2026, 11, 13, 12) do
      error = assert_raises(ApplicationError) { capture_io { run_task } }
      assert_equal "insufficient_meals", error.code
    end
    assert_equal 0, Menu.count
  end

  private

  # A Rake task runs once per process unless re-enabled.
  def run_task
    task = Rake::Task["menu:generate"]
    task.reenable
    task.invoke
  end
end
