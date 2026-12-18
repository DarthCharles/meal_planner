require "test_helper"

# Runs the real stream handler against committed account and checklist changes.
class ShoppingListDeliveryTest < ActiveSupport::TestCase
  include HouseholdAccountMembers
  self.use_transactional_tests = false

  test "a checklist commit reaches the active member even when the removed socket is still subscribed" do
    owner = member("delivery-owner", role: "owner", joined_at: Time.current)
    guest = member("delivery-guest", joined_at: Time.current)
    menu = create_menu
    meal = create_meal("Delivery meal", :dinner)
    ingredient = add_recipe_row(meal, "Delivery apple", 2, :piece).ingredient
    schedule_meal(menu, meal, weekday: :monday)
    service = ShoppingListService.new
    item = service.start(household: household, menu_id: menu.id).first.list.items.sole
    management = Minitest::Mock.new
    management.expect(:delete_login, nil, [], subject: guest.user.subject)

    with_inline_cable do |server, adapter|
      with_subscription(server, owner, menu) do |active_frames|
        with_subscription(server, guest, menu) do |removed_frames|
          # Neither socket listens on its remote disconnect stream here.
          HouseholdAccountService.new(management: management).remove(household: household,
            actor_id: owner.id, id: guest.id)
          assert_empty removed_frames

          service.check(household: household, menu_id: menu.id, item_id: item.id, checked: true)

          message = ActiveSupport::JSON.decode(ActiveSupport::JSON.encode(active_frames.sole.fetch(:message)))
          assert_equal ["item_changed", menu.id, 2, item.id],
            [message["type"], message["menu_id"], message["version"], message.dig("item", "id")]
          assert_equal [{ type: "disconnect", reason: "remote", reconnect: false }], removed_frames

          active_frames.clear
          failure = ->(*) { raise ActiveRecord::StatementTimeout }
          Membership.stub(:uncached, failure) do
            assert_raises(ActiveRecord::StatementTimeout) do
              adapter.broadcast(ShoppingListChannel.broadcasting_for(menu.id), message.to_json)
            end
          end
          assert_empty active_frames
        end
      end
    end
    management.verify
  ensure
    menu&.destroy!
    meal&.destroy!
    ingredient&.destroy!
    [guest, owner].compact.each do |membership|
      Membership.where(id: membership.id).delete_all
      User.where(id: membership.user_id).delete_all
    end
    @household&.setting&.destroy!
    @household&.destroy!
  end

  private

  def with_inline_cable
    server = ActionCable.server
    adapter = ActionCable::SubscriptionAdapter::Inline.new(server)
    post = ->(&task) { task.call }
    invoke = ->(receiver, method, *args, connection:) { receiver.public_send(method, *args) }
    server.stub(:pubsub, adapter) do
      server.event_loop.stub(:post, post) do
        server.worker_pool.stub(:async_invoke, invoke) { yield server, adapter }
      end
    end
  end

  def with_subscription(server, membership, menu)
    socket = ApplicationCable::Connection.new(server, Rack::MockRequest.env_for("/cable"))
    socket.membership_id = membership.id
    frames = []
    socket.stub(:transmit, ->(frame) { frames << frame }) do
      channel = ShoppingListChannel.new(socket, SecureRandom.uuid, { menu_id: menu.id })
      channel.subscribe_to_channel
      assert_equal [{ identifier: channel.identifier, type: "confirm_subscription" }], frames
      frames.clear
      yield frames
    ensure
      channel&.unsubscribe_from_channel
    end
  end
end
