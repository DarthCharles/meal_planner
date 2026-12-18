require "test_helper"

class ShoppingListChannelTest < ActionCable::Channel::TestCase
  include HouseholdAccountMembers

  setup do
    @membership = member("subscriber", role: "owner")
    stub_connection membership_id: @membership.id
    @menu = create_menu(Date.new(2026, 12, 7))
  end

  test "rejects a menu in another household even with a supplied household ID" do
    foreign = create_menu(household: create_household)

    subscribe menu_id: foreign.id, household_id: foreign.household_id

    assert subscription.rejected?
    assert_no_streams
  end

  test "subscribes only to the requested menu before its list starts" do
    other_menu = create_menu(Date.new(2026, 12, 14))

    subscribe menu_id: @menu.id
    assert subscription.confirmed?
    assert_has_stream ShoppingListChannel.broadcasting_for(@menu.id)
    assert_has_no_stream ShoppingListChannel.broadcasting_for(other_menu.id)
  end

  test "rejects subscribing to an existing menu after the connection's membership is removed" do
    @membership.destroy!

    subscribe menu_id: @menu.id

    assert subscription.rejected?
    assert_no_streams
  end

  test "rejects malformed IDs and deleted menus" do
    deleted_id = @menu.id
    @menu.destroy!

    [{}, { menu_id: deleted_id }, { menu_id: 0 }, { menu_id: true }, { menu_id: "#{deleted_id}x" },
      { menu_id: [deleted_id] }, { menu_id: SecureRandom.uuid_v7 }].each do |params|
      subscribe(**params)
      assert subscription.rejected?, "Expected rejection for #{params.inspect}"
      assert_no_streams
    end
  end

  test "list_changed carries the menu and the list's version" do
    assert_broadcast_on(stream, { type: "list_changed", menu_id: @menu.id, version: 3 }) do
      ShoppingListChannel.broadcast_list_changed(@menu.id, 3)
    end
  end

  test "item_changed carries the version and the whole item" do
    item = { id: SecureRandom.uuid_v7, checked_at: nil }
    assert_broadcast_on(stream, { type: "item_changed", menu_id: @menu.id, version: 4, item: item }) do
      ShoppingListChannel.broadcast_item_changed(@menu.id, 4, item)
    end
  end

  test "menu_changed carries only the menu" do
    assert_broadcast_on(stream, { type: "menu_changed", menu_id: @menu.id }) do
      ShoppingListChannel.broadcast_menu_changed(@menu.id)
    end
  end

  private

  def stream = ShoppingListChannel.broadcasting_for(@menu.id)
end
