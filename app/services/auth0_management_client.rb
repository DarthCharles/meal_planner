require "net/http"
require "singleton"

# Calls the Management API without logging credentials or response bodies.
class Auth0ManagementClient
  include Singleton

  PasswordLink = Data.define(:set_password_url, :expires_at)
  class LoginNotFound < StandardError; end

  TICKET_TTL = 24.hours.to_i
  TIMEOUT = 2

  def initialize
    @token_lock = Mutex.new
  end

  def create_login(email:, name:)
    response = management_request(Net::HTTP::Post, "users", {
      connection: settings.database_connection, email: email, name: name,
      password: "Aa1!#{SecureRandom.hex(24)}", verify_email: false
    })
    raise ApplicationError.invalid_field(:email, :invalid) if response.code == "400"
    raise ApplicationError.conflict(:email_taken) if response.code == "409"

    required_string(document(response), "user_id")
  end

  def create_password_link(subject:)
    issued_at = Time.current
    response = management_request(Net::HTTP::Post, "tickets/password-change", {
      user_id: subject, mark_email_as_verified: true, ttl_sec: TICKET_TTL, client_id: settings.spa_client_id
    })
    PasswordLink.new(set_password_url: required_string(document(response), "ticket"), expires_at: issued_at + TICKET_TTL)
  end

  def set_blocked(subject:, blocked:)
    response = management_request(Net::HTTP::Patch, user_path(subject), { blocked: blocked })
    raise LoginNotFound if !blocked && response.code == "404"

    ensure_success(response)
  end

  def delete_login(subject:)
    response = management_request(Net::HTTP::Delete, user_path(subject))
    ensure_success(response) unless response.code == "404"
  end

  private

  def settings = Rails.application.config.x.auth0

  def user_path(subject) = "users/#{URI.encode_uri_component(subject)}"

  def management_request(method, path, body = nil)
    token = access_token
    response = send_request(method, "api/v2/#{path}", body, token: token)
    if response.code == "401"
      # Leave a token another request may already have refreshed in place.
      @token_lock.synchronize { @token = nil if @token.equal?(token) }
      unavailable!
    end
    response
  end

  def access_token
    @token_lock.synchronize do
      now = Process.clock_gettime(Process::CLOCK_MONOTONIC)
      return @token if @token && now < @refresh_at

      if [settings.issuer, settings.management_client_id, settings.management_client_secret].any?(&:blank?)
        unavailable!
      end

      response = send_request(Net::HTTP::Post, "oauth/token", {
        grant_type: "client_credentials", client_id: settings.management_client_id,
        client_secret: settings.management_client_secret, audience: "#{settings.issuer}api/v2/"
      })
      payload = document(response)
      lifetime = payload["expires_in"]
      unavailable! unless lifetime.is_a?(Numeric) && lifetime.positive?

      @token = required_string(payload, "access_token")
      @refresh_at = now + lifetime - [30, lifetime / 10.0].min
      @token
    end
  end

  def send_request(method, path, body, token: nil)
    uri = URI.join(settings.issuer, path)
    request = method.new(uri)
    request["Authorization"] = "Bearer #{token}" if token
    if body
      request["Content-Type"] = "application/json"
      request.body = JSON.generate(body)
    end
    Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: TIMEOUT,
      read_timeout: TIMEOUT, write_timeout: TIMEOUT, max_retries: 0) do |http|
      http.request(request)
    end
  rescue IOError, SystemCallError, SocketError, Timeout::Error, OpenSSL::SSL::SSLError,
      Net::HTTPBadResponse, Net::ProtocolError
    unavailable!
  end

  def ensure_success(response)
    unavailable! unless response.is_a?(Net::HTTPSuccess)
  end

  def document(response)
    ensure_success(response)
    JSON.parse(response.body.to_s).tap { |body| unavailable! unless body.is_a?(Hash) }
  rescue JSON::ParserError
    unavailable!
  end

  def required_string(body, key)
    value = body[key]
    unavailable! unless value.is_a?(String) && value.present?
    value
  end

  def unavailable!
    raise ApplicationError.unavailable(:account_service_unavailable), cause: nil
  end
end
