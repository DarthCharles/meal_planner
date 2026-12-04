require "test_helper"

class SharedShoppingListServiceTest < ActiveSupport::TestCase
  self.use_transactional_tests = false

  setup do
    @menu = Menu.create!(from: Time.utc(2026, 12, 7), to: Time.utc(2026, 12, 13))
    @weekday = Weekday.find_or_initialize_by(name: "monday")
    @new_weekday = @weekday.new_record?
    @weekday.save!
    day = @menu.days.create!(weekday: @weekday)
    @meal = Meal.create!(name: "Shared list recipe", description: "Recipe", servings: 1)
    day.daily_meals.create!(meal: @meal)
    @unit = Unit.find_or_initialize_by(code: "piece")
    @new_unit = @unit.new_record?
    @unit.update!(name: Unit::DEFAULTS.fetch("piece")) if @new_unit
    @ingredients = []
    ["Shared list apple", "Shared list pear"].each do |name|
      ingredient = Ingredient.create!(name: name)
      @ingredients << ingredient
      @meal.meal_ingredients.create!(ingredient: ingredient, unit: @unit, quantity: 2)
    end
  end

  teardown do
    @menu&.destroy!
    @meal&.destroy!
    @ingredients&.each(&:destroy!)
    @weekday.destroy! if @new_weekday
    @unit.destroy! if @new_unit
  end

  test "simultaneous starts use the same list and save one set of purchases" do
    results = concurrently(1, 2) { SharedShoppingListService.new.start(menu_id: @menu.id) }

    assert_equal 1, results.count { |_, created| created }
    assert_equal results.first.first, results.last.first
    assert_equal 1, ShoppingList.where(menu_id: @menu.id).count
    assert_equal @ingredients.map(&:id).sort, @menu.reload.shopping_list.items.pluck(:ingredient_id).sort
  end

  test "simultaneous writes to different rows preserve both checks" do
    service = SharedShoppingListService.new
    list, = service.start(menu_id: @menu.id)
    item_ids = list.fetch(:items).pluck("id")

    concurrently(*item_ids) do |item_id|
      SharedShoppingListService.new.check(menu_id: @menu.id, item_id: item_id, checked: true)
    end

    items = service.read(menu_id: @menu.id).fetch(:items)
    assert_equal item_ids, items.pluck("id")
    assert items.all? { |item| item.fetch("checked_at").present? }
  end

  private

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
