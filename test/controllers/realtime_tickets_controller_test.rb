require "test_helper"

# Exercises the bearer-authenticated exchange and its persisted ticket.
class RealtimeTicketsControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests

  test "returns a no-store ticket with a UTC millisecond expiry and stores only its digest" do
    travel_to Time.utc(2026, 12, 17, 12, 0, 0, 123_000), with_usec: true do
      post "/realtime/tickets"

      assert_response :created
      assert_equal "no-store", response.headers["Cache-Control"]
      assert_equal ["data"], response.parsed_body.keys
      data = response.parsed_body.fetch("data")
      assert_equal %w[expires_at ticket], data.keys.sort
      ticket = data.fetch("ticket")
      assert_match(/\A[A-Za-z0-9_-]{43}\z/, ticket)
      assert_equal "2026-12-17T12:00:30.123Z", data.fetch("expires_at")

      row = RealtimeTicket.sole
      assert_equal @authenticated_membership.id, row.membership_id
      assert_equal Digest::SHA256.hexdigest(ticket), row.digest
      assert_equal (Time.current + 30.seconds), row.expires_at
      refute_includes row.attributes.values, ticket
    end
  end

  test "leaves live tickets alone and clears unused tickets that have expired" do
    freeze_time do
      post "/realtime/tickets"
      expired_id = RealtimeTicket.sole.id
      travel 1.second
      post "/realtime/tickets"
      live_id = RealtimeTicket.where.not(id: expired_id).sole.id
      travel 29.seconds
      post "/realtime/tickets"

      assert_response :created
      assert_equal 2, RealtimeTicket.count
      assert_not RealtimeTicket.exists?(expired_id)
      assert RealtimeTicket.exists?(live_id)
    end
  end

  test "requires a bearer token" do
    post "/realtime/tickets", headers: { "Authorization" => nil }

    assert_error 401, "unauthenticated"
    assert_equal "Bearer", response.headers["WWW-Authenticate"]
    assert_equal "no-store", response.headers["Cache-Control"]
    assert_empty RealtimeTicket.all
  end

  test "returns authentication_unavailable when the signing key cannot be fetched" do
    @jwks_offline = true
    post "/realtime/tickets"

    assert_error 503, "authentication_unavailable"
    assert_empty RealtimeTicket.all
  end

  test "returns database_busy when the ticket write times out" do
    failure = ->(*) { raise ActiveRecord::StatementTimeout }
    RealtimeTicket.stub(:create!, failure) { post "/realtime/tickets" }

    assert_error 503, "database_busy"
    assert_empty RealtimeTicket.all
  end

  private

  def assert_error(status, code)
    assert_response status
    assert_equal({ "error" => { "code" => code } }, response.parsed_body)
  end
end
