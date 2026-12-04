require "test_helper"

class ShoppingListChannelTest < ActionCable::Channel::TestCase
  setup do
    stub_connection
    @menu = Menu.create!(from: Time.utc(2026, 12, 7), to: Time.utc(2026, 12, 13))
  end

  test "subscribes only to the requested menu before its list starts" do
    other_menu = Menu.create!(from: @menu.from + 7.days, to: @menu.to + 7.days)

    subscribe menu_id: @menu.id
    assert subscription.confirmed?
    assert_has_stream_for @menu.id
    assert_has_no_stream_for other_menu.id

    subscribe menu_id: other_menu.id.to_s
    assert subscription.confirmed?
    assert_has_stream_for other_menu.id
    assert_has_no_stream_for @menu.id
  end

  test "rejects malformed IDs and deleted menus" do
    @menu.destroy!

    [{}, { menu_id: @menu.id }, { menu_id: 0 }, { menu_id: true },
     { menu_id: "#{@menu.id}x" }, { menu_id: [@menu.id] }, { menu_id: @menu.id.to_f }].each do |params|
      subscribe(**params)
      assert subscription.rejected?, "Expected rejection for #{params.inspect}"
      assert_no_streams
    end
  end
end
