require "net/http"
require "singleton"

# Keeps one Auth0 JWKS per process and limits outbound refreshes across threads.
class Auth0KeyCache
  include Singleton

  REFRESH_INTERVAL = 3600
  RETRY_INTERVAL = 30

  def initialize
    @mutex = Mutex.new
    @refresh_finished = ConditionVariable.new
    @refreshing = false
    @keys = {}
    @refresh_at = 0
    @retry_at = 0
    @unavailable = false
  end

  def fetch(issuer:, kid:)
    @mutex.synchronize do
      if (key = @keys[kid])
        if !@refreshing && monotonic_now >= @refresh_at && monotonic_now >= @retry_at
          @refreshing = true
          Thread.new { refresh(issuer) }
        end
        return key
      end

      @refresh_finished.wait(@mutex) while @refreshing
      return @keys[kid] if @keys.key?(kid)
      return missing_key if monotonic_now < @retry_at

      @refreshing = true
    end

    refresh(issuer)
    @mutex.synchronize { @keys[kid] || missing_key }
  end

  private

  def missing_key
    raise ApplicationError.unavailable(:authentication_unavailable) if @unavailable

    nil
  end

  def refresh(issuer)
    keys = download(issuer)
  rescue IOError, SystemCallError, SocketError, Timeout::Error, OpenSSL::SSL::SSLError,
      Net::HTTPBadResponse, Net::ProtocolError, JSON::ParserError
    # A failed download leaves the last successful key set in place.
  ensure
    @mutex.synchronize do
      @unavailable = keys.nil?
      @keys = keys if keys
      now = monotonic_now
      @refresh_at = keys ? now + REFRESH_INTERVAL : now
      # A key rotated just after a successful refresh can be rejected until the cooldown ends.
      @retry_at = now + RETRY_INTERVAL
      @refreshing = false
      @refresh_finished.broadcast
    end
  end

  def monotonic_now
    Process.clock_gettime(Process::CLOCK_MONOTONIC)
  end

  def download(issuer)
    uri = URI.join(issuer, ".well-known/jwks.json")
    response = Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 2,
      read_timeout: 2, write_timeout: 2, max_retries: 0) do |http|
      http.get(uri.request_uri)
    end
    raise IOError, "Auth0 JWKS request failed" unless response.is_a?(Net::HTTPSuccess)

    document = JSON.parse(response.body)
    raise IOError, "Invalid Auth0 JWKS" unless document.is_a?(Hash) && document["keys"].is_a?(Array)

    document["keys"].each_with_object({}) do |jwk, keys|
      next unless jwk.is_a?(Hash) && jwk["kty"] == "RSA" && jwk["kid"].is_a?(String)
      next unless [nil, "sig"].include?(jwk["use"]) && [nil, "RS256"].include?(jwk["alg"])
      next unless jwk["n"].is_a?(String) && jwk["e"].is_a?(String)

      begin
        keys[jwk["kid"]] = JWT::JWK.import(jwk).public_key
      rescue OpenSSL::PKey::PKeyError, ArgumentError, JWT::JWKError
        next
      end
    end
  end
end
