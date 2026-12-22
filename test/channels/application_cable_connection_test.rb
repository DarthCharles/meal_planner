require "test_helper"

class ApplicationCableConnectionTest < ActionCable::Connection::TestCase
  tests ApplicationCable::Connection
  include HouseholdAccountMembers

  setup do
    @membership = member("cable", role: "owner", joined_at: Time.current)
    @service = RealtimeTicketService.new
  end

  test "a connection identifies the membership and consumes the ticket once" do
    ticket = issue.ticket
    connect params: { ticket: ticket }
    assert_equal @membership.id, connection.membership_id
    assert_reject_connection { connect params: { ticket: ticket } }
  end

  test "refuses a missing, malformed or unknown ticket" do
    assert_reject_connection { connect }
    ["bad+ticket", ["a" * 43], "a" * 43].each do |ticket|
      assert_reject_connection { connect params: { ticket: ticket } }
    end
  end

  test "accepts a ticket immediately before expiry and refuses it at expiry or later" do
    freeze_time do
      before, boundary, after = Array.new(3) { issue }
      travel_to before.expires_at - Rational(1, 1000), with_usec: true
      connect params: { ticket: before.ticket }
      assert_equal @membership.id, connection.membership_id
      travel_to boundary.expires_at, with_usec: true
      assert_reject_connection { connect params: { ticket: boundary.ticket } }
      travel_to after.expires_at + 1.second
      assert_reject_connection { connect params: { ticket: after.ticket } }
    end
  end

  %i[membership user household].each do |record|
    test "refuses a ticket after its #{record} is soft-deleted" do
      ticket = issue.ticket
      { membership: @membership, user: @membership.user, household: household }
        .fetch(record).update!(deleted_at: Time.current)
      assert_reject_connection { connect params: { ticket: ticket } }
    end
  end

  test "deleting the membership cascades to its tickets and refuses the connection" do
    ticket = issue.ticket
    assert_difference "RealtimeTicket.count", -1 do
      @membership.delete
    end
    assert_reject_connection { connect params: { ticket: ticket } }
  end

  private

  def issue = @service.issue(membership_id: @membership.id)
end

# Drives the mounted Rack path so Rails performs the WebSocket origin and log handling.
class CableHandshakeTest < ActionDispatch::IntegrationTest
  include HouseholdAccountMembers

  APP_ORIGIN = "https://client.example.test"
  UPGRADE = { "HTTP_CONNECTION" => "Upgrade", "HTTP_UPGRADE" => "websocket",
    "HTTP_SEC_WEBSOCKET_VERSION" => "13", "HTTP_SEC_WEBSOCKET_KEY" => "dGhlIHNhbXBsZSBub25jZQ==" }.freeze

  test "refuses a missing or unlisted origin before consuming a ticket" do
    membership = member("cable", role: "owner", joined_at: Time.current)
    service = RealtimeTicketService.new
    ticket = service.issue(membership_id: membership.id).ticket
    host! "api.example.test"

    refused_origins = [nil, "https://wrong.example.test", "http://api.example.test",
      "https://client.example.test.evil.test", "http://client.example.test", "https://client.example.test:8443"]
    ActionCable.server.config.stub(:allowed_request_origins, [APP_ORIGIN]) do
      refused_origins.each do |origin|
        get "/cable?ticket=#{ticket}", headers: UPGRADE.merge("HTTP_ORIGIN" => origin).compact
        assert_response :not_found
      end
    end
    assert_equal membership.id, service.consume(ticket: ticket)
  end

  test "Cable allows Comal's origin and not the host it was reached on" do
    config = ActionCable.server.config
    assert_equal [Rails.application.config.x.app_origin], config.allowed_request_origins
    assert_not config.allow_same_origin_as_host
  end

  test "filters ticket values in Rails and Cable request lines" do
    membership = member("cable", role: "owner", joined_at: Time.current)
    ticket = RealtimeTicketService.new.issue(membership_id: membership.id).ticket
    output = StringIO.new
    logger = ActiveSupport::Logger.new(output)

    Rails.stub(:logger, logger) do
      ActionCable.server.stub(:logger, logger) do
        get "/cable?ticket=#{ticket}", headers: UPGRADE
        assert_response :not_found
      end
    end

    path = %("/cable?ticket=[FILTERED]")
    assert_includes output.string, "Started GET #{path} for"
    assert_includes output.string, "Started GET #{path} [WebSocket]"
    assert_includes output.string, "Finished #{path} [WebSocket]"
    refute_includes output.string, ticket
  end

  test "an allowed origin gets the standard unauthorized frame for a missing ticket" do
    assert_equal [{ "type" => "disconnect", "reason" => "unauthorized", "reconnect" => false }, :close],
      cable_frames("/cable")
  end

  test "an allowed origin with a valid ticket gets a welcome frame and consumes the ticket" do
    membership = member("cable", role: "owner", joined_at: Time.current)
    ticket = RealtimeTicketService.new.issue(membership_id: membership.id).ticket

    assert_difference "RealtimeTicket.count", -1 do
      assert_equal [{ "type" => "welcome" }], cable_frames("/cable?ticket=#{ticket}")
    end
  end

  {
    "a lock timeout" => -> { raise ActiveRecord::LockWaitTimeout },
    "a deadlock" => -> { raise ActiveRecord::Deadlocked }
  }.each do |description, fail_lookup|
    test "#{description} closes the upgrade once and leaves the ticket available" do
      membership = member("cable", role: "owner", joined_at: Time.current)
      service = RealtimeTicketService.new
      ticket = service.issue(membership_id: membership.id).ticket
      reject_registration = ->(*) { flunk "A failed connection must not register" }

      ActionCable.server.stub(:add_connection, reject_registration) do
        Membership.stub(:active_account, fail_lookup) do
          assert_equal [{ "type" => "disconnect", "reason" => "database_busy", "reconnect" => true }, :close],
            cable_frames("/cable?ticket=#{ticket}")
        end
      end

      assert_equal membership.id, service.consume(ticket: ticket)
    end
  end

  test "propagates a statement error unrelated to database contention" do
    membership = member("cable", role: "owner", joined_at: Time.current)
    ticket = RealtimeTicketService.new.issue(membership_id: membership.id).ticket
    failure = -> { raise ActiveRecord::StatementInvalid, "unexpected database error" }

    Membership.stub(:active_account, failure) do
      assert_raises(ActiveRecord::StatementInvalid) { cable_frames("/cable?ticket=#{ticket}") }
    end
  end

  test "a connected member gets a remote disconnect when the owner removes them" do
    owner = member("cable-owner", role: "owner", joined_at: Time.current)
    guest = member("cable-guest", joined_at: Time.current)
    ticket = RealtimeTicketService.new.issue(membership_id: guest.id).ticket
    management = Minitest::Mock.new
    management.expect(:delete_login, nil, [], subject: guest.user.subject)

    frames = cable_frames("/cable?ticket=#{ticket}") do
      HouseholdAccountService.new(management: management).remove(household: household,
        actor_id: owner.id, id: guest.id)
    end

    assert_equal [{ "type" => "welcome" },
      { "type" => "disconnect", "reason" => "remote", "reconnect" => false }, :close], frames
    management.verify
  end

  private

  def cable_frames(path)
    server = ActionCable.server
    frames = []
    upgraded = []
    env = Rack::MockRequest.env_for(path, UPGRADE.merge("HTTP_ORIGIN" => APP_ORIGIN,
      "stream.send" => ->(bytes) { frames << bytes },
      "async.callback" => ->(upgrade) { upgraded << upgrade }))
    invoke = ->(receiver, method, *args, connection: nil) { receiver.send(method, *args) }
    post = ->(&task) { task.call }

    server.config.stub(:allowed_request_origins, [APP_ORIGIN]) do
      server.event_loop.stub(:post, post) do
        server.worker_pool.stub(:async_invoke, invoke) do
          _, _, body = Rails.application.call(env)
          yield if block_given?
        ensure
          upgraded.first&.last&.close
          body&.close
        end
      end
    end

    assert_equal 101, upgraded.sole.first
    assert_equal "HTTP/1.1 101 Switching Protocols", frames.first.lines.first.strip
    frames.drop(1).map do |frame|
      case frame.getbyte(0)
      when 0x81 then JSON.parse(frame.byteslice(2..))
      when 0x88 then :close
      else flunk "Unexpected WebSocket frame header: #{frame.getbyte(0)}"
      end
    end
  end
end
