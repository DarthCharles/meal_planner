require "test_helper"

# Writers on separate connections must see each other's commits, so these
# tests run outside the test transaction and delete what they create.
class ShoppingListConcurrencyTest < ActiveSupport::TestCase
  self.use_transactional_tests = false

  test "simultaneous starts use the same list and save one set of purchases" do
    with_shared_list_menu do
      results = concurrently(1, 2) { ShoppingListService.new.start(household: household, menu_id: @menu.id) }

      assert_equal 1, results.count { |_, created| created }
      assert_equal results.first.first.list, results.last.first.list
      assert_equal 1, ShoppingList.where(menu_id: @menu.id).count
      assert_equal @ingredients.map(&:id).sort, @menu.reload.shopping_list.items.pluck(:ingredient_id).sort
    end
  end

  test "simultaneous writes to different rows preserve both checks" do
    with_shared_list_menu do
      service = ShoppingListService.new
      item_ids = service.start(household: household, menu_id: @menu.id).first.list.items.pluck(:id)

      concurrently(*item_ids) do |item_id|
        ShoppingListService.new.check(household: household, menu_id: @menu.id, item_id: item_id, checked: true)
      end

      items = service.read(household: household, menu_id: @menu.id).list.items
      assert_equal item_ids.sort, items.map(&:id).sort
      assert items.all?(&:checked?)
      assert_equal 1 + item_ids.size, @menu.reload.shopping_list.version
    end
  end

  private

  # Builds a menu with one meal of two ingredients and deletes them afterwards,
  # even when the test fails.
  def with_shared_list_menu
    @menu = create_menu(Date.new(2026, 12, 7))
    @meal = create_meal("Shared list recipe", :dinner)
    schedule_meal(@menu, @meal, weekday: :monday)
    @ingredients = ["Shared list apple", "Shared list pear"].map do |name|
      add_recipe_row(@meal, name, 2, :piece).ingredient
    end
    yield
  ensure
    @menu&.destroy!
    @meal&.destroy!
    @ingredients&.each(&:destroy!)
    @household&.setting&.destroy!
    @household&.destroy!
  end

  def concurrently(*inputs)
    ready = Queue.new
    start = Queue.new
    threads = inputs.map do |input|
      Thread.new do
        ShoppingList.connection_pool.with_connection do |connection|
          ready << connection.object_id
          start.pop
          yield input
        end
      end
    end

    connection_ids = inputs.map { ready.pop(timeout: 10) }
    assert connection_ids.all?, "Each writer must acquire a database connection"
    assert_equal inputs.size, connection_ids.uniq.size
    inputs.each { start << true }
    threads.map(&:value)
  ensure
    threads&.size&.times { start << true }
    threads&.each { |thread| thread.join if thread.alive? }
  end
end
