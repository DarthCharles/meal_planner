require "test_helper"

# Covers the invitation, password link, and member removal HTTP contracts.
class HouseholdMembersControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  include ActionCable::TestHelper
  include ManagementRequests
  include HouseholdAccountMembers

  SUBJECT = "auth0|guest"
  EMAIL = "guest@example.test"
  INVITATION = { email: "  GUEST@EXAMPLE.TEST  ", name: " Guest Cook " }.freeze

  teardown do
    assert_empty management_requests
  end

  test "the owner receives an invited member and a one-day password link" do
    freeze_time do
      expect_management_token
      expect_login
      expect_password_link SUBJECT

      invite

      assert_response :created
      membership = User.find_by!(subject: SUBJECT).membership
      assert_equal({
        "member" => { "id" => membership.id, "name" => "Guest Cook", "email" => EMAIL,
          "role" => "member", "status" => "invited", "joined_at" => nil },
        "set_password_url" => TICKET_URL, "expires_at" => (Time.current + 24.hours).utc.iso8601(3)
      }, response.parsed_body.fetch("data"))
      assert_equal "no-store", response.headers["Cache-Control"]
    end
  end

  test "invitee email is filtered in request and SQL logs" do
    expect_management_token
    expect_login
    expect_password_link SUBJECT
    output = StringIO.new
    logger = ActiveSupport::Logger.new(output)
    logger.level = Logger::DEBUG

    ActionController::Base.stub(:logger, logger) do
      ActiveRecord::Base.stub(:logger, logger) { invite }
    end

    assert_response :created
    assert_match(/Parameters:.*"email"\s*=>\s*"\[FILTERED\]"/, output.string)
    assert_match(/INSERT INTO "users".*\["email", "\[FILTERED\]"\]/, output.string)
    refute_includes output.string.downcase, EMAIL
    refute_includes output.string, TICKET_URL
  end

  test "a member cannot invite, issue links, or remove accounts" do
    guest = member(SUBJECT, joined_at: 1.day.ago)
    pending = member("pending")
    auth = headers_for(guest)

    post "/api/household/members", headers: auth, params: INVITATION, as: :json
    assert_error 403, "owner_required"
    post "/api/household/members/#{pending.id}/set_password_link", headers: auth
    assert_error 403, "owner_required"
    delete "/api/household/members/#{pending.id}", headers: auth
    assert_error 403, "owner_required"
  end

  test "an invalid invitation reports both invalid fields" do
    post "/api/household/members", params: { email: "a@b", name: " " }, as: :json

    assert_error 422, "validation_failed"
    assert_equal({ "email" => [{ "code" => "invalid" }], "name" => [{ "code" => "blank" }] },
      response.parsed_body.dig("error", "fields"))
  end

  test "an Auth0 create-login 400 returns an invalid email error" do
    expect_management_token
    expect_login status: Net::HTTPBadRequest

    assert_no_difference ["User.count", "Membership.count"] do
      invite
    end

    assert_error 422, "validation_failed"
    assert_equal({ "email" => [{ "code" => "invalid" }] }, response.parsed_body.dig("error", "fields"))
  end

  test "a taken email returns a conflict" do
    member("existing", email: EMAIL)
    invite
    assert_error 409, "email_taken"
  end

  test "an unavailable Management API returns a service error for an invitation" do
    expect_management_token
    expect_login status: Net::HTTPServiceUnavailable
    invite
    assert_error 503, "account_service_unavailable"
  end

  test "the owner can issue a new link for an invited member" do
    guest = member(SUBJECT)
    expect_management_token
    expect_password_link SUBJECT, url: "#{TICKET_URL}-new"
    travel_to Time.utc(2026, 12, 4, 12) do
      Time.use_zone("America/Hermosillo") { post "/api/household/members/#{guest.id}/set_password_link" }
    end

    assert_response :ok
    assert_equal "#{TICKET_URL}-new", response.parsed_body.dig("data", "set_password_url")
    assert_equal "2026-12-05T12:00:00.000Z", response.parsed_body.dig("data", "expires_at")
    assert_equal "no-store", response.headers["Cache-Control"]
  end

  test "link requests refuse a member who has joined" do
    guest = member(SUBJECT, joined_at: 1.day.ago)
    post "/api/household/members/#{guest.id}/set_password_link"
    assert_error 409, "member_joined"
  end

  test "an unavailable Management API returns a service error for a new link" do
    guest = member(SUBJECT)
    expect_management_token
    expect_password_link SUBJECT, status: Net::HTTPServiceUnavailable
    post "/api/household/members/#{guest.id}/set_password_link"
    assert_error 503, "account_service_unavailable"
  end

  test "link and removal lookups hide foreign and soft-deleted memberships" do
    foreign = member("foreign", household: create_household)
    deleted = member("deleted")
    deleted.update!(deleted_at: Time.current)
    [foreign.id, deleted.id, "invalid"].each do |id|
      post "/api/household/members/#{id}/set_password_link"
      assert_error 404, "member_not_found"
      delete "/api/household/members/#{id}"
      assert_error 404, "member_not_found"
    end
  end

  test "the owner cannot remove themselves" do
    delete "/api/household/members/#{@authenticated_membership.id}"
    assert_error 409, "cannot_remove_self"
  end

  test "the owner removes a member and their session loses access" do
    guest = member(SUBJECT, joined_at: 1.minute.ago)
    auth = headers_for(guest)
    expect_management_token
    expect_delete_login SUBJECT
    messages = capture_broadcasts("action_cable/#{guest.id}") do
      delete "/api/household/members/#{guest.id}"
    end

    assert_equal [{ "type" => "disconnect", "reconnect" => false }], messages
    assert_response :no_content
    assert_equal "no-store", response.headers["Cache-Control"]
    get "/api/me", headers: auth
    assert_error 401, "unauthenticated"
    post "/api/realtime/tickets", headers: auth
    assert_error 401, "unauthenticated"
  end

  test "an unavailable Management API returns a service error for removal" do
    guest = member(SUBJECT)
    expect_management_token
    expect_delete_login SUBJECT, status: Net::HTTPServiceUnavailable
    assert_no_broadcasts("action_cable/#{guest.id}") { delete "/api/household/members/#{guest.id}" }
    assert_error 503, "account_service_unavailable"
  end

  test "a disconnect broadcast failure is logged and the removal succeeds" do
    guest = member(SUBJECT)
    expect_management_token
    expect_delete_login SUBJECT
    messages = []
    failure = ->(*) { raise IOError, "Cable offline" }
    Rails.logger.stub(:error, ->(message) { messages << message }) do
      ActionCable.server.stub(:broadcast, failure) { delete "/api/household/members/#{guest.id}" }
    end

    assert_response :no_content
    assert_not Membership.exists?(guest.id)
    assert_equal ["Cable disconnect failed for membership #{guest.id}: IOError: Cable offline"], messages
  end

  test "a database timeout returns database_busy for removal" do
    guest = member(SUBJECT)
    get "/api/me"
    assert_response :ok
    expect_management_token
    expect_delete_login SUBJECT
    failure = ->(*) { raise ActiveRecord::LockWaitTimeout }
    Household.stub(:transaction, failure) { delete "/api/household/members/#{guest.id}" }
    assert_error 503, "database_busy"
  end

  private

  def invite
    post "/api/household/members", params: INVITATION, as: :json
  end

  def expect_login(status: Net::HTTPCreated)
    expect_management "POST", "/api/v2/users", status, { user_id: SUBJECT }
  end

  def assert_error(status, code)
    assert_response status
    assert_equal code, response.parsed_body.dig("error", "code")
    assert_equal "no-store", response.headers["Cache-Control"]
  end
end
