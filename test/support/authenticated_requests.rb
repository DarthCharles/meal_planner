require "minitest/mock"

# Issues local RS256 test tokens and intercepts the JWKS HTTP request.
module AuthenticatedRequests
  ISSUER = "https://tenant.example.test/"
  AUDIENCE = "https://api.example.test"
  SPA = "spa-client"
  POSTMAN = "postman-client"
  NAMESPACE = "https://comal.app/claims"
  SETTINGS = ActiveSupport::OrderedOptions[
    issuer: ISSUER, audience: AUDIENCE, spa_client_id: SPA,
    postman_client_id: POSTMAN, claims_namespace: NAMESPACE,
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
  end

  def create_authenticated_member(household:, subject: SUBJECT, role: "owner")
    user = User.create!(issuer: ISSUER, subject: subject)
    household.memberships.create!(user: user, role: role, joined_at: Time.current)
  end

  def auth_headers(claims = {}, key: KEY, kid: "current", algorithm: "RS256")
    payload = {
      "iss" => ISSUER, "aud" => AUDIENCE, "azp" => SPA, "sub" => SUBJECT,
      "exp" => 5.minutes.from_now.to_i,
      "#{NAMESPACE}/email" => "cook@example.test",
      "#{NAMESPACE}/email_verified" => true,
      "#{NAMESPACE}/name" => "Test Cook"
    }.merge(claims).compact
    { "Authorization" => "Bearer #{JWT.encode(payload, key, algorithm, kid: kid)}" }
  end

  %i[get post put patch delete head].each do |verb|
    define_method(verb) do |path, **options|
      process(verb, path, **options)
    end
  end

  def process(method, path, headers: nil, **options)
    headers ||= {}
    headers = auth_headers.merge(headers).compact unless method.to_s == "options"

    http = Object.new
    management_response = method(:get_management_response)
    http.define_singleton_method(:request) { |request| management_response.call(request) }
    jwks_response = method(:get_jwks)
    assert_path = ->(path) { assert_equal "/.well-known/jwks.json", path }
    http.define_singleton_method(:get) do |path|
      assert_path.call(path)
      jwks_response.call
    end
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
