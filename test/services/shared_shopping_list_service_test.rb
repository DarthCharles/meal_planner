require "test_helper"
require "minitest/mock"

class SharedShoppingListServiceTest < ActiveSupport::TestCase
  include ActionCable::TestHelper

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

  test "starts and check changes broadcast only after the outer commit" do
    service = SharedShoppingListService.new
    stream = ShoppingListChannel.broadcasting_for(@menu.id)
    event = { "type" => "shopping_list_changed", "menu_id" => @menu.id }
    item_id = nil

    messages = capture_broadcasts(stream) do
      ShoppingList.transaction do
        list, = service.start(menu_id: @menu.id.to_s)
        item_id = list.fetch(:items).first.fetch("id")
        assert_no_broadcasts stream
      end
    end
    assert_equal [event], messages

    assert_no_broadcasts(stream) { service.start(menu_id: @menu.id) }
    [true, false].each do |checked|
      messages = capture_broadcasts(stream) do
        ShoppingList.transaction do
          service.check(menu_id: @menu.id, item_id: item_id, checked: checked)
          assert_no_broadcasts stream
        end
      end
      assert_equal [event], messages
      assert_no_broadcasts(stream) { service.check(menu_id: @menu.id, item_id: item_id, checked: checked) }
    end
  end

  test "rolled back starts and checks do not broadcast" do
    service = SharedShoppingListService.new
    stream = ShoppingListChannel.broadcasting_for(@menu.id)

    assert_no_broadcasts(stream) do
      ShoppingList.transaction do
        service.start(menu_id: @menu.id)
        raise ActiveRecord::Rollback
      end
    end
    assert_nil service.read(menu_id: @menu.id)

    list, = service.start(menu_id: @menu.id)
    item_id = list.fetch(:items).first.fetch("id")
    assert_no_broadcasts(stream) do
      ShoppingList.transaction do
        service.check(menu_id: @menu.id, item_id: item_id, checked: true)
        raise ActiveRecord::Rollback
      end
    end
    assert_nil ShoppingListItem.find(item_id).checked_at
  end

  test "broadcast failure leaves the committed start successful and logs the failure" do
    failure = ->(*) { raise IOError, "adapter unavailable" }
    log = Minitest::Mock.new
    log.expect(:call, nil, ["Shopping list broadcast failed for menu #{@menu.id}: IOError: adapter unavailable"])

    pubsub_adapter.stub(:broadcast, failure) do
      Rails.logger.stub(:error, log) do
        list, created = SharedShoppingListService.new.start(menu_id: @menu.id)
        assert created
        assert ShoppingList.exists?(list.fetch(:id))
      end
    end
    log.verify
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
