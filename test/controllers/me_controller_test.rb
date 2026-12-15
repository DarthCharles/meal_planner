require "test_helper"

class MeControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests

  def authenticated_member? = false

  test "returns the signed-in profile and syncs only changed claims" do
    assert_difference "User.count", 1 do
      get "/me", headers: auth_headers({
        "aud" => [AuthenticatedRequests::AUDIENCE, "#{AuthenticatedRequests::ISSUER}userinfo"],
        "nbf" => 1.second.ago.to_i
      })
      assert_response :ok
    end

    user = User.find_by!(issuer: AuthenticatedRequests::ISSUER, subject: "social|123")
    assert_equal({
      "user" => { "id" => user.id, "name" => "Test Cook", "email" => "cook@example.test", "email_verified" => true },
      "household" => nil
    }, response.parsed_body.fetch("data"))
    assert_equal "no-store", response.headers["Cache-Control"]

    travel 1.minute do
      assert_no_difference "User.count" do
        get "/me"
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

  test "recovers when another first request has already inserted the identity" do
    user = User.create!(issuer: AuthenticatedRequests::ISSUER, subject: "social|123",
      email: "earlier@example.test")
    # Simulate the initial lookup missing a row that exists by insert time.
    User.stub(:find_by, nil) { get "/me" }

    assert_response :ok
    assert_equal user.id, response.parsed_body.dig("data", "user", "id")
    assert_equal "cook@example.test", user.reload.email
    assert_equal 1, User.where(issuer: user.issuer, subject: user.subject).count
  end

  test "rejects missing and malformed authorization before looking up a shopping list" do
    [nil, "", "Bearer", "Basic token", "Bearer token", "Bearer a.b.c, Bearer x.y.z"].each do |header|
      get "/menus/#{SecureRandom.uuid_v7}/shopping_list",
        headers: { "Authorization" => header, "If-None-Match" => '"1"' }
      assert_unauthenticated(challenge: header.to_s.start_with?("Bearer ") ? 'Bearer error="invalid_token"' : "Bearer")
    end
    assert_nil @jwks_requests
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
      service = AuthenticationService.new(environment: ActiveSupport::EnvironmentInquirer.new(env), keys: key_source)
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
