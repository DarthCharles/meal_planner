require "test_helper"

# Drives sign-in, session lifetime, sign-out, and the origin check the way a
# browser does: cookies come only from earlier responses.
class SessionsControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  include ManagementRequests
  include HouseholdAccountMembers

  setup { @default_headers.delete("Cookie") }

  teardown do
    assert_empty management_requests
  end

  test "sign-in sends the browser to Auth0 with PKCE and keeps its secrets out of the page's reach" do
    query = start_sign_in(locale: "es")

    uri = URI(response.location)
    assert_equal "https://tenant.example.test/authorize", "#{uri.scheme}://#{uri.host}#{uri.path}"
    assert_equal({ "response_type" => "code", "client_id" => CLIENT_ID, "redirect_uri" => "#{ORIGIN}/api/auth/callback",
      "scope" => "openid profile email", "ui_locales" => "es-419 es", "code_challenge_method" => "S256" },
      query.except("state", "nonce", "code_challenge"))
    assert_match(/\Acomal_sign_in=.*; path=\/; .*httponly; samesite=lax\z/i, set_cookie("comal_sign_in"))
    refute_includes response.headers["Set-Cookie"].to_s, query["state"]
    assert_equal "no-store", response.headers["Cache-Control"]
  end

  test "the callback creates a session that later requests use, and returns to the opened page" do
    guest = member("auth0|guest")
    freeze_time do
      assert_no_difference "Household.count" do
        sign_in(return_to: "/menus/1?day=monday", claims: { "sub" => guest.user.subject, "email" => "Guest@example.test" })
      end

      assert_redirected_to "#{ORIGIN}/menus/1?day=monday"
      cookie = set_cookie("comal_session")
      assert_match(/; path=\/; expires=#{Regexp.escape(2.weeks.from_now.httpdate)}; httponly; samesite=strict\z/i, cookie)
      token = cookie[/\Acomal_session=([^;]+)/, 1]
      session = Session.find_by!(user: guest.user)
      assert_equal [Digest::SHA256.hexdigest(token), 2.weeks.from_now], [session.digest, session.expires_at]
      assert_equal [household.id, "member", Time.current], [guest.reload.household_id, guest.role, guest.joined_at]
    end

    get "/api/me"
    assert_response :ok
    assert_equal "guest@example.test", response.parsed_body.dig("data", "user", "email")
  end

  test "each sign-in creates a new session and deletes expired ones" do
    sign_in
    first = own_session
    first.update!(expires_at: 1.second.ago)

    sign_in

    assert_not Session.exists?(first.id)
    assert_not_equal first.digest, own_session.digest
  end

  test "a wrong, missing, or reused state fails without calling Auth0" do
    start_sign_in
    get "/api/auth/callback", params: { code: "code", state: "wrong" }
    assert_failed
    get "/api/auth/callback", params: { code: "code" }
    assert_failed

    reused = sign_in
    get "/api/auth/callback", params: { code: "code", state: reused["state"] }
    assert_failed
  end

  test "a stale callback leaves the sign-in in progress to finish" do
    stale = start_sign_in
    query = start_sign_in
    get "/api/auth/callback", params: { code: "code", state: stale["state"] }
    assert_failed
    assert_nil set_cookie("comal_sign_in")

    finish_sign_in(query)
    assert_redirected_to "#{ORIGIN}/"
  end

  test "a matching callback uses up the sign-in even when it fails" do
    refused_code = -> { expect_management "POST", "/oauth/token", Net::HTTPForbidden, { error: "invalid_grant" } }
    [[{ error: "access_denied" }, -> {}], [{ code: "code" }, refused_code]].each do |params, expect_auth0|
      query = start_sign_in
      expect_auth0.call
      get "/api/auth/callback", params: { state: query["state"], **params }
      assert_failed

      # A second exchange would be an unexpected Auth0 request.
      get "/api/auth/callback", params: { code: "code", state: query["state"] }
      assert_failed
    end
  end

  test "a sign-in left open for ten minutes fails" do
    query = start_sign_in
    travel 10.minutes + 1.second
    get "/api/auth/callback", params: { code: "code", state: query["state"] }
    assert_failed
  end

  test "a wrong nonce, a refused code, an Auth0 error, or an outage fails" do
    assert_no_difference "Session.count" do
      sign_in(claims: { "nonce" => "other" })
      assert_failed

      query = start_sign_in
      expect_management "POST", "/oauth/token", Net::HTTPForbidden, { error: "invalid_grant" }
      get "/api/auth/callback", params: { code: "code", state: query["state"] }
      assert_failed

      query = start_sign_in
      expect_management "POST", "/oauth/token", Timeout::Error
      get "/api/auth/callback", params: { code: "code", state: query["state"] }
      assert_failed

      query = start_sign_in
      get "/api/auth/callback", params: { error: "access_denied", state: query["state"] }
      assert_failed

      @jwks_offline = true
      @jwks_time = 5000
      sign_in(claims: {}, kid: "uncached")
      assert_failed
    end
  end

  test "a busy database fails the sign-in" do
    failure = ->(*) { raise ActiveRecord::LockWaitTimeout }
    Session.stub(:create!, failure) { sign_in }
    assert_failed
  end

  test "a return path outside Comal becomes the start page" do
    ["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "meals", "", nil, "/#{"a" * 1000}"].each do |path|
      sign_in(return_to: path)
      assert_redirected_to "#{ORIGIN}/", path.inspect
    end
  end

  test "the longest accepted return path fits in the sign-in cookie" do
    # 997, 166, and 249 characters fill the 1000 bytes of the path as JSON.
    Rails.application.config.x.stub(:app_origin, "https://comal.example.test") do
      { "a" => 997, "<" => 166, "😀" => 249 }.each do |character, count|
        longest = "/#{character * count}"
        assert_equal longest, pending_return_path(longest), character
        assert_operator set_cookie("__Host-Http-comal_sign_in")[/\A[^;]+/].bytesize, :<=, 4096, character
        assert_equal "/", pending_return_path(longest + character), character
      end
    end
  end

  test "a session cookie that is not UTF-8 is signed out, and signing out clears it" do
    broken = { "Cookie" => "comal_session=%ff" }
    get "/api/me", headers: broken
    assert_error 401, "unauthenticated"

    delete "/api/auth/session", headers: broken
    assert_response :ok
    assert_match(/\Acomal_session=;/, set_cookie("comal_session"))
  end

  test "a first callback creates an owner, household settings, and a session for an unverified login" do
    freeze_time do
      assert_difference ["User.count", "Household.count", "HouseholdSetting.count", "Membership.count", "Session.count"] do
        sign_in(locale: "en", return_to: "/meals", claims: {
          "sub" => "auth0|ana", "email" => " ANA@EXAMPLE.TEST ", "email_verified" => false, "name" => " Ana "
        })
      end
      assert_redirected_to "#{ORIGIN}/meals"
      assert set_cookie("comal_session")
      user = own_session.user
      owner = user.membership
      assert_equal [ISSUER, "auth0|ana", "ana@example.test", false], [user.issuer, user.subject, user.email, user.email_verified]
      assert_equal ["owner", Time.current], [owner.role, owner.joined_at]
      assert_equal "Ana's household", owner.household.name
      assert_equal 2, owner.household.setting.default_people_count
    end
  end

  test "household names use the sign-in locale and fall back when a usable name is absent" do
    [
      ["es", "Ana", "Hogar de Ana"],
      ["unknown", "Ana", "Hogar de Ana"],
      [nil, nil, "Mi hogar"],
      ["en", "  ", "My household"],
      ["es", " LOGIN4@example.test ", "Mi hogar"]
    ].each_with_index do |(locale, name, expected_name), index|
      subject = "auth0|login#{index}"
      sign_in(locale: locale, claims: { "sub" => subject, "email" => "login#{index}@example.test", "name" => name })
      assert_redirected_to "#{ORIGIN}/"
      assert_equal expected_name, User.find_by!(issuer: ISSUER, subject: subject).membership.household.name
    end
  end

  test "another login's email stays reserved even after soft deletion" do
    existing = member("auth0|existing", email: "taken@example.test").user
    [nil, Time.current].each do |deleted_at|
      existing.update!(deleted_at: deleted_at)

      assert_no_account_writes do
        sign_in(claims: { "sub" => "auth0|new", "email" => " TAKEN@EXAMPLE.TEST " })
      end
      assert_redirected_to "#{ORIGIN}/?sign_in=email_in_use"
      assert_nil set_cookie("comal_session")
    end
  end

  test "a known login with a deleted user, membership, or household gets no session" do
    %i[user membership household].each do |deleted_record|
      home = create_household
      owner = member("auth0|#{deleted_record}", household: home, role: "owner", joined_at: 1.day.ago)
      { user: owner.user, membership: owner, household: home }.fetch(deleted_record).update!(deleted_at: Time.current)
      assert_no_account_writes do
        sign_in(claims: { "sub" => owner.user.subject, "email" => "available@example.test" })
      end
      assert_redirected_to "#{ORIGIN}/?sign_in=no_account"
      assert_nil set_cookie("comal_session")
      assert_nil owner.user.reload.email
    end
  end

  test "a known login without a membership gets no session" do
    user = User.create!(issuer: ISSUER, subject: "auth0|no-membership", email: "cook2@example.test")

    assert_no_account_writes do
      sign_in(claims: { "sub" => user.subject, "email" => user.email })
    end
    assert_redirected_to "#{ORIGIN}/?sign_in=no_account"
    assert_nil set_cookie("comal_session")
  end

  test "an inactive login without an email claim still has no account" do
    user = member("auth0|inactive", email: "inactive@example.test").user
    user.update!(deleted_at: Time.current)

    assert_no_account_writes do
      sign_in(claims: { "sub" => user.subject, "email" => nil })
    end
    assert_redirected_to "#{ORIGIN}/?sign_in=no_account"
    assert_nil set_cookie("comal_session")
    assert_equal "inactive@example.test", user.reload.email
  end

  test "a new login without an email fails and logs neither the subject nor the name" do
    warnings = []
    SessionsController.logger.stub(:warn, ->(message) { warnings << message }) do
      assert_no_account_writes do
        sign_in(claims: { "sub" => "auth0|private-subject", "email" => nil, "name" => "Private Name" })
      end
    end
    assert_failed
    assert_includes warnings, "Sign-in failed: a new login had no email claim"
    refute_match(/private-subject|Private Name/, warnings.join("\n"))
  end

  test "a database timeout during provisioning rolls back the user, household, and settings" do
    create = Household.method(:create!)
    fail_after_create = ->(**attributes) do
      create.call(**attributes)
      raise ActiveRecord::LockWaitTimeout
    end
    Household.stub(:create!, fail_after_create) do
      assert_no_account_writes do
        sign_in(claims: { "sub" => "auth0|new", "email" => "new@example.test" })
      end
    end
    assert_failed
  end

  test "an unresolved provisioning collision fails without logging the database error" do
    warnings = []
    conflict = ->(**) { raise ActiveRecord::RecordNotUnique, "Key (email)=(private@example.test) already exists" }
    SessionsController.logger.stub(:warn, ->(message) { warnings << message }) do
      Household.stub(:create!, conflict) do
        assert_no_account_writes do
          sign_in(claims: { "sub" => "auth0|new", "email" => "private@example.test" })
        end
      end
    end
    assert_failed
    assert_includes warnings, "Sign-in failed: an account provisioning conflict could not be resolved"
    refute_match(/private@example\.test/, warnings.join("\n"))
  end

  test "a new household and the existing household can only read their own meals" do
    existing_meal = create_meal("Existing recipe")
    sign_in(claims: { "sub" => "auth0|new", "email" => "new@example.test" })
    new_household = own_session.user.membership.household
    get "/api/meals"
    assert_response :ok
    assert_empty response.parsed_body.fetch("data")
    new_meal = create_meal("New recipe", household: new_household)

    get "/api/meals"
    assert_response :ok
    assert_equal [new_meal.id], response.parsed_body.fetch("data").pluck("id")

    get "/api/meals", headers: session_headers(@authenticated_membership.user)
    assert_response :ok
    assert_equal [existing_meal.id], response.parsed_body.fetch("data").pluck("id")
  end

  test "a second sign-in keeps the household and owner join date" do
    claims = { "sub" => "auth0|new", "email" => "new@example.test" }
    sign_in(claims: claims)
    owner = own_session.user.membership

    travel 1.day
    assert_no_difference ["User.count", "Household.count", "HouseholdSetting.count", "Membership.count"] do
      assert_difference "Session.count" do
        sign_in(locale: "en", claims: claims.merge("name" => "Updated Name"))
      end
    end
    assert_redirected_to "#{ORIGIN}/"
    assert_equal owner.joined_at, owner.reload.joined_at
    assert_equal "Hogar de Test Cook", owner.household.name
  end

  test "a request renews a session at most once an hour" do
    freeze_time
    sign_in

    travel 1.hour
    get "/api/me"
    assert_nil response.headers["Set-Cookie"]

    travel 1.second
    get "/api/me"
    assert_match(/expires=#{Regexp.escape(2.weeks.from_now.httpdate)}; httponly; samesite=strict/i, set_cookie("comal_session"))
    assert_equal 2.weeks.from_now, own_session.expires_at
  end

  test "two weeks without a visit end the session" do
    sign_in
    # Send the cookie even though a browser would have dropped it.
    kept = { "Cookie" => "comal_session=#{cookies["comal_session"]}" }

    travel 2.weeks - 1.minute
    get "/api/meals", headers: kept
    assert_response :ok

    travel 2.weeks + 1.second
    get "/api/meals", headers: kept
    assert_error 401, "unauthenticated"
  end

  test "signing out ends the session for every copy of the cookie and works twice" do
    sign_in
    copy = { "Cookie" => "comal_session=#{cookies["comal_session"]}" }

    2.times do
      delete "/api/auth/session"
      assert_response :ok
      assert_equal({ "data" => { "sign_out_url" =>
        "https://tenant.example.test/v2/logout?#{{ client_id: CLIENT_ID, returnTo: ORIGIN }.to_query}" } }, response.parsed_body)
      assert cookies["comal_session"].blank?
    end

    get "/api/me", headers: copy
    assert_error 401, "unauthenticated"
  end

  test "a request that can change data needs Comal's origin" do
    sign_in
    [nil, "null", "https://evil.example", "http://127.0.0.1:3000", "#{ORIGIN}.evil.example"].each do |origin|
      patch "/api/settings", params: { default_people_count: 7 }, as: :json, headers: { "Origin" => origin }
      assert_error 403, "invalid_origin"
      delete "/api/auth/session", headers: { "Origin" => origin }
      assert_error 403, "invalid_origin"
    end
    assert_equal 2, household.setting.reload.default_people_count

    get "/api/me", headers: { "Origin" => nil }
    assert_response :ok
  end

  test "an HTTPS origin gets secure, prefixed cookies even when the proxy uses HTTP" do
    Rails.application.config.x.stub(:app_origin, "https://comal.example.test") do
      get "/api/auth/sign_in"
      assert_match(/\A__Host-Http-comal_sign_in=.*; path=\/; .*secure; httponly; samesite=lax\z/i, set_cookie("__Host-Http-comal_sign_in"))

      delete "/api/auth/session", headers: { "Origin" => "https://comal.example.test", "Cookie" => "__Host-Http-comal_session=#{"a" * 43}" }
      assert_match(/\A__Host-Http-comal_session=; path=\/; .*secure; httponly; samesite=strict\z/i, set_cookie("__Host-Http-comal_session"))
    end
  end

  test "the authorization code and state stay out of the request log" do
    output = StringIO.new
    Rails.stub(:logger, ActiveSupport::Logger.new(output)) do
      get "/api/auth/callback", params: { code: "secret-code", state: "secret-state" }
    end
    assert_includes output.string, "/api/auth/callback?code=[FILTERED]&state=[FILTERED]"
    refute_match(/secret-(code|state)/, output.string)
  end

  private

  def assert_no_account_writes(&block)
    assert_no_difference ["User.count", "Household.count", "HouseholdSetting.count", "Membership.count", "Session.count"], &block
  end

  # Returns the query Rails sent to Auth0.
  def start_sign_in(**params)
    get "/api/auth/sign_in", params: params.compact
    assert_response :found
    Rack::Utils.parse_query(URI(response.location).query)
  end

  # Signs in through Auth0's side of the flow and returns the query it received.
  def sign_in(claims: {}, kid: "current", **params)
    finish_sign_in(start_sign_in(**params), claims: claims, kid: kid)
  end

  def finish_sign_in(query, claims: {}, kid: "current")
    token = id_token({ "nonce" => query["nonce"], **claims }, kid: kid)
    expect_management "POST", "/oauth/token", Net::HTTPOK, { id_token: token } do |body|
      assert_equal({ "grant_type" => "authorization_code", "client_id" => CLIENT_ID, "client_secret" => "comal-secret",
        "code" => "code", "redirect_uri" => "#{ORIGIN}/api/auth/callback" }, body.except("code_verifier"))
      assert_equal query["code_challenge"], Base64.urlsafe_encode64(Digest::SHA256.digest(body["code_verifier"]), padding: false)
    end
    get "/api/auth/callback", params: { code: "code", state: query["state"] }
    query
  end

  # The return path Rails kept in the encrypted cookie.
  def pending_return_path(return_to)
    start_sign_in(return_to: return_to)
    env = Rails.application.env_config.merge(Rack::MockRequest.env_for("/", "HTTP_COOKIE" => set_cookie("__Host-Http-comal_sign_in")[/\A[^;]+/]))
    ActionDispatch::Request.new(env).cookie_jar.encrypted["__Host-Http-comal_sign_in"].fetch("return_to")
  end

  # The session from the latest sign-in, beside the helper's year-long one.
  def own_session = Session.where(expires_at: ..1.month.from_now).sole

  def set_cookie(name) = Array(response.headers["Set-Cookie"]).flat_map(&:lines).map(&:chomp).find { |line| line.start_with?("#{name}=") }

  def assert_failed
    assert_redirected_to "#{ORIGIN}/?sign_in=failed"
    assert_nil set_cookie("comal_session")
  end
end
