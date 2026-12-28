require "test_helper"
require "active_record/testing/query_assertions"

class MeControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  include ManagementRequests
  include HouseholdAccountMembers
  include ActiveRecord::Assertions::QueryAssertions

  teardown do
    assert_empty management_requests
  end

  test "returns the signed-in profile with one read and no write" do
    assert_queries_count(1) { get "/api/me" }

    assert_response :ok
    user = @authenticated_membership.user
    assert_equal({
      "user" => { "id" => user.id, "name" => "Test Cook", "email" => "cook@example.test", "email_verified" => true },
      "household" => { "id" => household.id, "name" => household.name, "role" => "owner" }
    }, response.parsed_body.fetch("data"))
    assert_equal "no-store", response.headers["Cache-Control"]
    assert_nil response.headers["Set-Cookie"]
  end

  test "a member can delete their account" do
    guest = member("guest", joined_at: 1.day.ago)
    expect_management_token
    expect_delete_login guest.user.subject

    delete "/api/me", headers: headers_for(guest)

    assert_response :no_content
    assert_equal "no-store", response.headers["Cache-Control"]
    assert_not User.exists?(guest.user_id)
    assert @authenticated_membership.reload.owner?
  end

  test "an Auth0 error returns account_service_unavailable when deleting an account" do
    guest = member("guest", joined_at: 1.day.ago)
    expect_management_token
    expect_delete_login guest.user.subject, status: Net::HTTPTooManyRequests

    delete "/api/me", headers: headers_for(guest)

    assert_response :service_unavailable
    assert_equal "account_service_unavailable", response.parsed_body.dig("error", "code")
  end

  test "the last owner can delete their account when the Auth0 login is already gone" do
    expect_management_token
    expect_block_login SUBJECT, true, status: Net::HTTPNotFound

    delete "/api/me"

    assert_response :no_content
    assert household.reload.deleted_at?
    assert @authenticated_membership.reload.deleted_at?
    assert @authenticated_membership.user.reload.deleted_at?
    assert_not Session.exists?(user_id: @authenticated_membership.user_id)
  end

  test "a database timeout returns database_busy when deleting an account" do
    guest = member("guest", joined_at: 1.day.ago)
    expect_management_token
    expect_delete_login guest.user.subject
    failure = ->(*) { raise ActiveRecord::LockWaitTimeout }

    Household.stub(:transaction, failure) { delete "/api/me", headers: headers_for(guest) }

    assert_response :service_unavailable
    assert_equal "database_busy", response.parsed_body.dig("error", "code")
  end

  test "the API answers only under /api" do
    assert_raises(ActionController::RoutingError) { Rails.application.routes.recognize_path("/me") }
    assert_equal({ controller: "me", action: "show" }, Rails.application.routes.recognize_path("/api/me"))
  end
end
