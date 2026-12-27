require "test_helper"

# Covers household reads and owner-only renames through the API.
class HouseholdsControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  include HouseholdAccountMembers

  test "a member sees the household with visible members in order" do
    late = member("late", joined_at: 1.day.ago)
    early = member("early", joined_at: 2.days.ago)
    invite1 = member("invite1", created_at: 3.days.ago)
    invite2 = member("invite2", created_at: 2.days.ago)
    member("deleted").update!(deleted_at: Time.current)
    member("user_deleted").user.update!(deleted_at: Time.current)

    get "/api/household", headers: headers_for(early)

    assert_response :ok
    data = response.parsed_body.fetch("data")
    assert_equal household.id, data.fetch("id")
    assert_equal [@authenticated_membership.id, early.id, late.id, invite1.id, invite2.id], data.fetch("members").pluck("id")
    assert_equal %w[active active active invited invited], data.fetch("members").pluck("status")
    assert_equal %w[email id joined_at name role status], data.fetch("members").last.keys.sort
    assert_equal "no-store", response.headers["Cache-Control"]
  end

  test "join timestamps are UTC with milliseconds in any server time zone" do
    guest = member("guest", joined_at: Time.utc(2026, 12, 4, 12))

    Time.use_zone("America/Hermosillo") { get "/api/household" }

    assert_response :ok
    entry = response.parsed_body.dig("data", "members").find { |member| member["id"] == guest.id }
    assert_equal "2026-12-04T12:00:00.000Z", entry.fetch("joined_at")
  end

  test "household query count stays constant as members are added" do
    one = count_selects { get "/api/household" }
    assert_response :ok
    assert_equal 1, response.parsed_body.dig("data", "members").size

    8.times { |index| member("guest-#{index}") }

    assert_equal one, count_selects { get "/api/household" }
    assert_response :ok
    assert_equal 9, response.parsed_body.dig("data", "members").size
  end

  test "the owner can rename the household" do
    patch "/api/household", params: { name: "  The kitchen  " }, as: :json

    assert_response :ok
    assert_equal "The kitchen", response.parsed_body.dig("data", "name")
    assert_equal "The kitchen", household.reload.name
  end

  test "a blank name returns a validation error" do
    patch "/api/household", params: { name: " " }, as: :json

    assert_response 422
    assert_equal({ "code" => "validation_failed", "fields" => { "name" => [{ "code" => "blank" }] } },
      response.parsed_body.fetch("error"))
  end

  test "a member cannot rename the household" do
    guest = member("guest", joined_at: 1.day.ago)
    patch "/api/household", headers: headers_for(guest), params: { name: "Forbidden" }, as: :json

    assert_response :forbidden
    assert_equal "owner_required", response.parsed_body.dig("error", "code")
    assert_equal "Test household", household.reload.name
  end
end
