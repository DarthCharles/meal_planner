require "test_helper"

class ShoppingListChannelTest < ActionCable::Channel::TestCase
  setup do
    stub_connection
    @menu = create_menu(Date.new(2026, 12, 7))
  end

  test "subscribes only to the requested menu before its list starts" do
    other_menu = create_menu(Date.new(2026, 12, 14))

    subscribe menu_id: @menu.id
    assert subscription.confirmed?
    assert_has_stream ShoppingListChannel.broadcasting_for(@menu.id)
    assert_has_no_stream ShoppingListChannel.broadcasting_for(other_menu.id)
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
end
