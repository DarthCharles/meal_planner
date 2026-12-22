require "minitest/mock"

# Signs requests in with stored sessions, sends them from Comal's own origin,
# and intercepts every request to Auth0.
module AuthenticatedRequests
  ISSUER = "https://tenant.example.test/"
  CLIENT_ID = "comal-client"
  ORIGIN = Rails.application.config.x.app_origin
  SETTINGS = ActiveSupport::OrderedOptions[
    issuer: ISSUER, client_id: CLIENT_ID, client_secret: "comal-secret",
    management_client_id: "management-client", management_client_secret: "management-secret",
    database_connection: "Username-Password-Authentication"
  ].freeze
  SUBJECT = "social|123"
  KEY = OpenSSL::PKey::RSA.generate(2048)
  ROTATED_KEY = OpenSSL::PKey::RSA.generate(2048)

  def self.included(base)
    base.setup :create_default_authenticated_member
  end

  def create_default_authenticated_member
    @authenticated_membership = create_authenticated_member(household: household)
    @default_headers = { "Origin" => ORIGIN, **session_headers(@authenticated_membership.user) }
  end

  def create_authenticated_member(household:, subject: SUBJECT, role: "owner")
    user = User.create!(issuer: ISSUER, subject: subject, name: "Test Cook",
      email: ("cook@example.test" if subject == SUBJECT), email_verified: subject == SUBJECT)
    household.memberships.create!(user: user, role: role, joined_at: Time.current)
  end

  # The Cookie header of a new session. It expires late enough that requests
  # never renew it, and its ID leaves a test's stubbed UUIDs alone.
  def session_headers(user)
    token = SecureRandom.urlsafe_base64(32)
    Session.create!(id: SecureRandom.uuid, user: user, digest: Digest::SHA256.hexdigest(token), expires_at: 1.year.from_now)
    { "Cookie" => "#{SessionCookies.session_name}=#{token}" }
  end

  def id_token(claims = {}, key: KEY, kid: "current", algorithm: "RS256")
    payload = {
      "iss" => ISSUER, "aud" => CLIENT_ID, "sub" => SUBJECT, "exp" => 5.minutes.from_now.to_i,
      "email" => "cook@example.test", "email_verified" => true, "name" => "Test Cook"
    }.merge(claims).compact
    JWT.encode(payload, key, algorithm, kid: kid)
  end

  %i[get post put patch delete head].each do |verb|
    define_method(verb) do |path, **options|
      process(verb, path, **options)
    end
  end

  # A nil header drops the default: `"Cookie" => nil` sends the browser's own
  # cookies, which are none until a response sets one.
  def process(method, path, headers: nil, **options)
    headers = @default_headers.merge(headers || {}).compact

    http = Object.new
    respond = method(:get_auth0_response)
    http.define_singleton_method(:request) { |request| respond.call(request) }
    start_http = lambda do |host, port, use_ssl:, **, &block|
      assert_equal "tenant.example.test", host
      assert_equal 443, port
      assert use_ssl
      block.call(http)
    end

    Rails.application.config.x.stub(:auth0, -> { SETTINGS }) do
      Auth0KeyCache.stub(:instance, test_key_cache) do
        Auth0ManagementClient.stub(:instance, test_management_client) do
          Net::HTTP.stub(:start, start_http) do
            super(method, path, headers: headers, **options)
          end
        end
      end
    end
  end

  def get_jwks
    @jwks_requests = (@jwks_requests || 0) + 1
    raise IOError, "JWKS offline" if @jwks_offline

    response = Net::HTTPOK.new("1.1", "200", "OK")
    keys = (@jwks_keys || { "current" => KEY }).map do |kid, key|
      JWT::JWK.new(key.public_key, kid: kid).export
    end
    response.instance_variable_set(:@read, true)
    response.body = JSON.generate(keys: keys)
    response
  end

  private

  def get_auth0_response(request)
    request.path == "/.well-known/jwks.json" ? get_jwks : get_management_response(request)
  end

  def get_management_response(request)
    flunk "Unexpected Management API request: #{request.method} #{request.path}"
  end

  def test_management_client
    @test_management_client ||= Auth0ManagementClient.send(:new)
  end

  def test_key_cache
    @test_key_cache ||= Auth0KeyCache.send(:new).tap do |cache|
      # Advance cache time independently of the wall clock used by JWT.
      clock = -> { @jwks_time || 1000 }
      cache.define_singleton_method(:monotonic_now) { clock.call }
    end
  end
end
