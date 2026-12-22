# frozen_string_literal: true

require "test_helper"
require "minitest/mock"

class ShoppingListServiceTest < ActiveSupport::TestCase
  include ActionCable::TestHelper

  setup do
    @menu = create_menu(Date.new(2026, 12, 7), people_count: 1)
    @meal = create_meal("Shared list recipe", :dinner)
    schedule_meal(@menu, @meal, weekday: :monday)
    @apple_row = add_recipe_row(@meal, "Shared list apple", 2, :piece)
    @service = ShoppingListService.new
    @stream = ShoppingListChannel.broadcasting_for(@menu.id)
  end

  test "start rejects meal references outside the household before creating a list" do
    other = create_household
    foreign_meal = create_meal("Other meal", :dinner, household: other)
    @menu.slots.sole.update_columns(meal_id: foreign_meal.id)

    assert_no_difference %w[ShoppingList.count ShoppingListItem.count] do
      error = assert_raises(RuntimeError) { @service.start(household: household, menu_id: @menu.id) }
      assert_equal "Shopping list references a meal outside its household", error.message
    end
  end

  test "refresh rejects foreign ingredients before updating the list" do
    result, = @service.start(household: household, menu_id: @menu.id)
    foreign = create_ingredient("Other ingredient", household: create_household)
    @apple_row.update_columns(ingredient_id: foreign.id)

    assert_no_changes(-> { result.list.reload.attributes }) do
      assert_no_changes(-> { result.list.items.sole.reload.attributes }) do
        error = assert_raises(RuntimeError) { @service.refresh(household: household, menu_id: @menu.id) }
        assert_equal "Shopping list references an ingredient outside its household", error.message
      end
    end
  end

  test "starts and check changes broadcast only after the outer commit, with the version" do
    item_id = nil
    messages = capture_broadcasts(@stream) do
      ShoppingList.transaction do
        result, created = @service.start(household: household, menu_id: @menu.id)
        assert created
        item_id = result.list.items.sole.id
        assert_no_broadcasts @stream
      end
    end
    assert_equal [{ "type" => "list_changed", "menu_id" => @menu.id, "version" => 1 }], messages

    assert_no_broadcasts(@stream) { assert_not @service.start(household: household, menu_id: @menu.id).last }
    [[true, 2], [false, 3]].each do |checked, version|
      messages = capture_broadcasts(@stream) do
        ShoppingList.transaction do
          assert_equal version, @service.check(household: household, menu_id: @menu.id, item_id: item_id, checked: checked).version
          assert_no_broadcasts @stream
        end
      end
      message = messages.sole
      assert_equal ["item_changed", version, item_id, checked], [message["type"], message["version"],
        message.dig("item", "id"), message.dig("item", "checked_at").present?]
      assert_no_broadcasts(@stream) { @service.check(household: household, menu_id: @menu.id, item_id: item_id, checked: checked) }
    end
  end

  test "rolled back starts and checks do not broadcast" do
    assert_no_broadcasts(@stream) do
      ShoppingList.transaction do
        @service.start(household: household, menu_id: @menu.id)
        raise ActiveRecord::Rollback
      end
    end
    assert_nil @service.read(household: household, menu_id: @menu.id)

    item_id = @service.start(household: household, menu_id: @menu.id).first.list.items.sole.id
    assert_no_broadcasts(@stream) do
      ShoppingList.transaction do
        @service.check(household: household, menu_id: @menu.id, item_id: item_id, checked: true)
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
        result, created = @service.start(household: household, menu_id: @menu.id)
        assert created
        assert ShoppingList.exists?(result.list.id)
      end
    end
    log.verify
  end

  test "reads report stale when the menu, recipes, buying answers, or meals without rows change" do
    @service.start(household: household, menu_id: @menu.id)
    assert_not stale?

    changes = [
      -> { @menu.update!(people_count: 2) },
      -> { @apple_row.update!(quantity: 3) },
      -> { create_buying(@apple_row.ingredient, brand: "Orchard") },
      -> { schedule_meal(@menu, create_meal("Toast", :breakfast), weekday: :monday, meal_type: :breakfast) }
    ]
    changes.each do |change|
      # Match the stored list to the menu as it is now, then change one thing.
      calculator = ShoppingListCalculator.new(household: household, menu_id: @menu.id)
      @menu.reload.shopping_list.update_columns(source_digest: calculator.digest,
        meals_without_ingredients: calculator.meals_without_ingredients)
      assert_not stale?
      change.call
      assert stale?
    end
    assert_no_changes(-> { @menu.shopping_list.reload.attributes }) { @service.read(household: household, menu_id: @menu.id) }
  end

  test "refresh merges new lines into the items, keeping ids and checks" do
    pear = add_recipe_row(@meal, "Shared list pear", 3, :piece)
    plum = add_recipe_row(@meal, "Shared list plum", 1, :piece)
    salt = add_recipe_row(@meal, "Shared list salt", 1, :piece)
    items = @service.start(household: household, menu_id: @menu.id).first.list.items.index_by(&:ingredient_id)
    apple, pear_item, plum_item, salt_item = [@apple_row, pear, plum, salt].map { |row| items.fetch(row.ingredient_id) }
    [apple, pear_item, plum_item].each { |item| @service.check(household: household, menu_id: @menu.id, item_id: item.id, checked: true) }

    @apple_row.update!(quantity: 5) # Grew past the 2 bought: reopens.
    pear.update!(quantity: 1)       # Shrank: stays checked.
    plum.destroy!                   # Gone, checked: kept out of the menu.
    salt.destroy!                   # Gone, unchecked: deleted.
    bread = add_recipe_row(@meal, "Shared list bread", 1, :piece)

    result = nil
    assert_broadcasts(@stream, 1) { result = @service.refresh(household: household, menu_id: @menu.id) }
    assert_not result.stale
    assert_equal 5, result.list.version
    items = result.list.items.index_by(&:id)
    assert_equal [nil, "2", "piece", "5"],
      [items[apple.id].checked_at, Quantity.decimal_text(items[apple.id].checked_quantity), items[apple.id].checked_unit,
        Quantity.decimal_text(items[apple.id].quantity)]
    assert items[pear_item.id].checked?
    assert_equal [false, true], [items[plum_item.id].in_menu, items[plum_item.id].checked?]
    assert_not ShoppingListItem.exists?(salt_item.id)
    assert_not items.values.find { |item| item.ingredient_id == bread.ingredient_id }.checked?
    assert_not stale?
  end

  test "refresh compares amounts across kg and g and leaves an unchanged list alone" do
    rice = create_ingredient("Shared list rice")
    create_buying(rice, buy_by: "weight")
    row = add_recipe_row(@meal, rice, 900)
    item = @service.start(household: household, menu_id: @menu.id).first.list.items.find { |candidate| candidate.ingredient_id == rice.id }
    @service.check(household: household, menu_id: @menu.id, item_id: item.id, checked: true)

    assert_no_broadcasts(@stream) { assert_equal 2, @service.refresh(household: household, menu_id: @menu.id).list.version }

    row.update!(quantity: 1200) # 1.2 kg against 900 g bought.
    @service.refresh(household: household, menu_id: @menu.id)
    assert_equal [nil, "kg"], [item.reload.checked_at, item.unit]
  end

  test "refresh reopens a check in a unit that no longer compares and takes the people count" do
    egg = create_ingredient("Shared list egg")
    answer = create_buying(egg, buy_by: "piece")
    add_recipe_row(@meal, egg, 2, :piece)
    item = @service.start(household: household, menu_id: @menu.id).first.list.items.find { |candidate| candidate.ingredient_id == egg.id }
    @service.check(household: household, menu_id: @menu.id, item_id: item.id, checked: true)

    answer.assign_attributes(buy_by: "weight", grams_per_piece: 50) # Grams against pieces bought: reopens.
    household.save_buying!(answer)
    @menu.update!(people_count: 2)
    list = @service.refresh(household: household, menu_id: @menu.id).list
    assert_equal [nil, "200", "g", true],
      [item.reload.checked_at, Quantity.decimal_text(item.quantity), item.unit, item.approximate]
    assert_equal 2, list.people_count
    assert list.refreshed_at
  end

  test "a changed ingredient gives each saved list that holds it a new version and event" do
    rice = create_listed_ingredient("Shared list rice")
    add_recipe_row(@meal, rice, 100)
    later = create_menu(@menu.week_start + 7)
    schedule_meal(later, @meal, weekday: :monday)
    without = create_menu(@menu.week_start + 14)
    plain = create_meal("Without rice", :dinner)
    add_recipe_row(plain, "Shared list salt", 1)
    schedule_meal(without, plain, weekday: :monday)
    other = create_household
    foreign = create_menu(household: other)
    foreign_meal = create_meal("Other rice", :dinner, household: other)
    add_recipe_row(foreign_meal, rice, 100)
    schedule_meal(foreign, foreign_meal, weekday: :monday)
    menus = [@menu, later, without].map { |menu| @service.start(household: household, menu_id: menu.id).first.list }
    foreign_list = @service.start(household: other, menu_id: foreign.id).first.list

    messages = nil
    later_messages = nil
    assert_no_broadcasts(ShoppingListChannel.broadcasting_for(without.id)) do
      assert_no_broadcasts(ShoppingListChannel.broadcasting_for(foreign.id)) do
        later_messages = capture_broadcasts(ShoppingListChannel.broadcasting_for(later.id)) do
          messages = capture_broadcasts(@stream) do
            household.with_write_lock do
              rice.update!(shopping_category: "frozen")
              @service.ingredient_changed(household: household, ingredient_id: rice.id)
              assert_no_broadcasts @stream
            end
          end
        end
      end
    end

    assert_equal [{ "type" => "list_changed", "menu_id" => @menu.id, "version" => 2 }], messages
    assert_equal [{ "type" => "list_changed", "menu_id" => later.id, "version" => 2 }], later_messages
    assert_equal [2, 2, 1, 1], (menus + [foreign_list]).map { |list| list.reload.version }
    assert_not stale?
  end

  test "a changed ingredient uses as many queries for several lists as for one" do
    rice = create_listed_ingredient("Shared list rice")
    add_recipe_row(@meal, rice, 100)
    @service.start(household: household, menu_id: @menu.id)
    changed = -> { household.with_write_lock { @service.ingredient_changed(household: household, ingredient_id: rice.id) } }
    one_list = count_statements(&changed)

    3.times do |index|
      menu = create_menu(@menu.week_start + 7 * (index + 1))
      schedule_meal(menu, @meal, weekday: :monday)
      @service.start(household: household, menu_id: menu.id)
    end
    assert_equal one_list, count_statements(&changed)
  end

  test "refresh needs a started list" do
    error = assert_raises(ApplicationError) { @service.refresh(household: household, menu_id: @menu.id) }
    assert_equal "shopping_list_not_found", error.code
  end

  private

  def stale? = @service.read(household: household, menu_id: @menu.id).stale

  # Every statement, so that a write per list would show too.
  def count_statements
    statements = 0
    subscriber = ->(*, payload) { statements += 1 unless %w[SCHEMA TRANSACTION].include?(payload[:name]) }
    ActiveSupport::Notifications.subscribed(subscriber, "sql.active_record") { yield }
    statements
  end
end
