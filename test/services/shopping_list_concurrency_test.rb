require "test_helper"

# Checks and starts use separate sessions so they can see each other's commits.
class ShoppingListConcurrencyTest < ActiveSupport::TestCase
  include PostgreSQLConcurrency

  self.use_transactional_tests = false

  setup do
    @menu = create_menu(Date.new(2026, 12, 7))
    meal = create_meal("Shared list recipe", :dinner)
    schedule_meal(@menu, meal, weekday: :monday)
    @ingredients = ["Shared list apple", "Shared list pear"].map do |name|
      add_recipe_row(meal, name, 2, :piece).ingredient
    end
  end

  teardown do
    stop_database_workers
    purge_test_household(@household)
  end

  test "simultaneous starts use the same list and save one set of purchases" do
    worker = nil
    first = nil
    household_id = household.id
    Household.transaction do
      Household.lock("FOR NO KEY UPDATE").find(household_id)
      first = ShoppingListService.new.start(household: household, menu_id: @menu.id)
      worker, pid = on_separate_connection do
        ShoppingListService.new.start(household: Household.find(household_id), menu_id: @menu.id)
      end
      assert_waiting_for_lock(worker, pid, "FOR NO KEY UPDATE")
    end

    second = worker_result(worker)
    assert first.last
    refute second.last
    assert_equal first.first.list, second.first.list
    assert_equal 1, ShoppingList.where(menu_id: @menu.id).count
    assert_equal @ingredients.map(&:id).sort, @menu.reload.shopping_list.items.pluck(:ingredient_id).sort
  end

  test "simultaneous checks preserve both items and broadcast distinct committed versions" do
    service = ShoppingListService.new
    list = service.start(household: household, menu_id: @menu.id).first.list
    first_id, second_id = list.items.order(:id).ids
    household_id = household.id
    broadcasts = Queue.new
    broadcast = ->(menu_id, version, item) do
      transaction_open = database_connection.transaction_open?
      persisted_version = ShoppingList.find_by!(menu_id: menu_id).version
      broadcasts << [version, item.fetch("id"), transaction_open, persisted_version]
    end

    ShoppingListChannel.stub(:broadcast_item_changed, broadcast) do
      worker = nil
      Household.transaction do
        Household.lock("FOR NO KEY UPDATE").find(household_id)
        first = service.check(household: household, menu_id: @menu.id, item_id: first_id, checked: true)
        assert_equal 2, first.version
        worker, pid = on_separate_connection do
          service.check(household: Household.find(household_id), menu_id: @menu.id, item_id: second_id, checked: true)
        end
        assert_waiting_for_lock(worker, pid, "FOR NO KEY UPDATE")
        assert_empty broadcasts
      end
      assert_equal 3, worker_result(worker).version
    end

    assert_equal [first_id, second_id], list.items.order(:id).ids
    assert list.items.reload.all?(&:checked?)
    assert_equal 3, list.reload.version
    assert_equal 2, broadcasts.size
    events = Array.new(2) { broadcasts.pop }.sort_by(&:first)
    assert_equal [[2, first_id], [3, second_id]], events.map { |version, id, *| [version, id] }
    events.each do |version, _id, transaction_open, persisted_version|
      refute transaction_open
      assert_operator persisted_version, :>=, version
    end
  end
end
