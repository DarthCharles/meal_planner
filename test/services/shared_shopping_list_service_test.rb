require "test_helper"
require "minitest/mock"

class SharedShoppingListServiceTest < ActiveSupport::TestCase
  include ActionCable::TestHelper

  setup do
    @menu = Menu.create!(from: Time.utc(2026, 12, 7), to: Time.utc(2026, 12, 13))
    meal = create_meal("Shared list recipe")
    schedule_meal(@menu, meal, weekday: :monday)
    add_recipe_row(meal, "Shared list apple", 2, :piece)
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
end
