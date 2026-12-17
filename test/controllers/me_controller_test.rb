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

  test "returns the signed-in profile and syncs only changed claims" do
    assert_no_difference "User.count" do
      get "/me", headers: auth_headers({
        "aud" => [AuthenticatedRequests::AUDIENCE, "#{AuthenticatedRequests::ISSUER}userinfo"],
        "nbf" => 1.second.ago.to_i
      })
      assert_response :ok
    end

    user = @authenticated_membership.user.reload
    assert_equal({
      "user" => { "id" => user.id, "name" => "Test Cook", "email" => "cook@example.test", "email_verified" => true },
      "household" => { "id" => household.id, "name" => household.name, "role" => "owner" }
    }, response.parsed_body.fetch("data"))
    assert_equal "no-store", response.headers["Cache-Control"]

    travel 1.minute do
      assert_no_difference "User.count" do
        # The unchanged profile needs one account lookup and no write or transaction.
        assert_queries_count(1) { get "/me" }
        assert_response :ok
        assert_equal user.updated_at, User.find(user.id).updated_at

        namespace = AuthenticatedRequests::NAMESPACE
        get "/me", headers: auth_headers({
          "#{namespace}/email" => "updated@example.test", "#{namespace}/email_verified" => false,
          "email" => "ignored@example.test", "email_verified" => true
        })
        assert_response :ok
        profile = response.parsed_body.dig("data", "user")
        assert_equal user.id, profile.fetch("id")
        assert_equal "updated@example.test", profile.fetch("email")
        assert_equal false, profile.fetch("email_verified")
        assert_operator User.find(user.id).updated_at, :>, user.updated_at
      end
    end
  end

  test "rejects missing and malformed authorization before looking up a shopping list" do
    [nil, "", "Bearer", "Basic token", "Bearer token", "Bearer a.b.c, Bearer x.y.z"].each do |header|
      get "/menus/#{SecureRandom.uuid_v7}/shopping_list",
        headers: { "Authorization" => header, "If-None-Match" => '"1"' }
      assert_unauthenticated(challenge: header.to_s.start_with?("Bearer ") ? 'Bearer error="invalid_token"' : "Bearer")
    end
    assert_nil @jwks_requests
  end

  test "the first request records the member's join date and later requests stay read-only" do
    guest = member("guest")
    headers = headers_for(guest)
    freeze_time do
      updated_at = guest.updated_at
      assert_queries_match(/UPDATE "memberships" SET "joined_at".*"joined_at" IS NULL/, count: 1) do
        get "/me", headers: headers
      end
      assert_response :ok
      assert_equal Time.current, guest.reload.joined_at
      assert_equal updated_at, guest.updated_at
    end

    assert_queries_count(1) { get "/me", headers: headers }
    assert_response :ok
  end

  test "a member can delete their account" do
    guest = member("guest", joined_at: 1.day.ago)
    expect_management_token
    expect_delete_login guest.user.subject

    delete "/me", headers: headers_for(guest)

    assert_response :no_content
    assert_equal "no-store", response.headers["Cache-Control"]
    assert_not User.exists?(guest.user_id)
    assert @authenticated_membership.reload.owner?
  end

  test "an Auth0 error returns account_service_unavailable when deleting an account" do
    guest = member("guest", joined_at: 1.day.ago)
    expect_management_token
    expect_delete_login guest.user.subject, status: Net::HTTPTooManyRequests

    delete "/me", headers: headers_for(guest)

    assert_response :service_unavailable
    assert_equal "account_service_unavailable", response.parsed_body.dig("error", "code")
  end

  test "a database timeout returns database_busy when deleting an account" do
    guest = member("guest", joined_at: 1.day.ago)
    expect_management_token
    expect_delete_login guest.user.subject
    failure = ->(*) { raise ActiveRecord::StatementTimeout }

    Membership.stub(:transaction, failure) { delete "/me", headers: headers_for(guest) }

    assert_response :service_unavailable
    assert_equal "database_busy", response.parsed_body.dig("error", "code")
  end

  test "rejects invalid access token claims without creating a user" do
    [
      { "exp" => 1.second.ago.to_i }, { "exp" => nil }, { "nbf" => 1.minute.from_now.to_i },
      { "aud" => "wrong-api" }, { "iss" => "https://wrong.example.test/" },
      { "azp" => "wrong-client" }, { "azp" => AuthenticatedRequests::POSTMAN },
      { "sub" => nil }, { "sub" => "" },
      { "aud" => AuthenticatedRequests::SPA },
      { "aud" => [AuthenticatedRequests::SPA, AuthenticatedRequests::AUDIENCE] }
    ].each do |claims|
      assert_no_difference "User.count" do
        get "/me", headers: auth_headers(claims)
        assert_unauthenticated
      end
    end
    assert_nil @jwks_requests
  end

  test "accepts a Postman token only in development" do
    token = auth_headers({ "azp" => AuthenticatedRequests::POSTMAN }).fetch("Authorization").delete_prefix("Bearer ")
    key_source = Object.new
    key_source.define_singleton_method(:fetch) { |**| AuthenticatedRequests::KEY.public_key }

    %w[development production test].each do |env|
      service = AuthenticationService.new(settings: AuthenticatedRequests::SETTINGS,
        environment: ActiveSupport::EnvironmentInquirer.new(env), keys: key_source)
      if env == "development"
        assert_instance_of AuthenticationService::Identity, service.call(token: token)
      else
        assert_raises(ApplicationError) { service.call(token: token) }
      end
    end
  end

  test "rejects unsigned tokens, symmetric tokens and invalid signatures" do
    get "/me", headers: auth_headers(key: nil, algorithm: "none")
    assert_unauthenticated

    get "/me", headers: auth_headers(key: "x" * 32, algorithm: "HS256")
    assert_unauthenticated
    assert_nil @jwks_requests

    get "/me", headers: auth_headers(key: AuthenticatedRequests::ROTATED_KEY)
    assert_unauthenticated
  end

  test "an unknown key triggers a rate-limited refetch for rotation" do
    get "/me"
    assert_response :ok

    @jwks_keys = { "rotated" => AuthenticatedRequests::ROTATED_KEY }
    rotated = auth_headers(key: AuthenticatedRequests::ROTATED_KEY, kid: "rotated")
    get "/me", headers: rotated
    assert_unauthenticated
    assert_equal 1, @jwks_requests

    @jwks_time = 1031
    get "/me", headers: rotated
    assert_response :ok
    assert_equal 2, @jwks_requests

    get "/me"
    assert_unauthenticated
    assert_equal 2, @jwks_requests
  end

  test "an outage preserves cached keys and returns 503 for an uncached key" do
    get "/me"
    assert_response :ok

    @jwks_offline = true
    @jwks_time = 4601
    get "/me", headers: auth_headers(kid: "uncached")
    assert_response :service_unavailable
    assert_equal "no-store", response.headers["Cache-Control"]
    assert_equal({ "error" => { "code" => "authentication_unavailable" } }, response.parsed_body)
    assert_equal 2, @jwks_requests

    get "/me"
    assert_response :ok
    assert_equal 2, @jwks_requests
  end

  test "an outage with an empty cache returns 503" do
    @jwks_offline = true
    get "/me"
    assert_response :service_unavailable
    assert_equal "authentication_unavailable", response.parsed_body.dig("error", "code")
  end

  private

  def assert_unauthenticated(challenge: 'Bearer error="invalid_token"')
    assert_response :unauthorized
    assert_equal "no-store", response.headers["Cache-Control"]
    assert_equal challenge, response.headers["WWW-Authenticate"]
    assert_equal({ "error" => { "code" => "unauthenticated" } }, response.parsed_body)
  end
end
