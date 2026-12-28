# Runs the Auth0 sign-in: the Authorization Code Flow with PKCE, a client
# secret, `state`, and `nonce`. It uses the ID token once and keeps no Auth0 token.
class SignInService
  # `pending` holds what the callback needs, kept in an encrypted cookie.
  Request = Data.define(:url, :pending)

  class Failed < StandardError; end

  # The browser's path to `GET /api/auth/callback`, registered in Auth0.
  CALLBACK_PATH = "/api/auth/callback"
  TOKEN_TIMEOUT = 5
  # The tenant offers Latin American Spanish and ignores a plain `es`.
  UI_LOCALES = { "en" => "en", "es" => "es-419 es" }.freeze
  # A path on this origin: one leading slash, and no backslash or control
  # character that a browser could read as another host.
  RETURN_PATH = %r{\A/(?![/\\])[^\\[:cntrl:]]*\z}
  # The pending cookie holds the path as JSON, where `<` takes six bytes and an
  # emoji four. Browsers keep about 4 KB of a cookie.
  RETURN_PATH_BYTES = 1000

  def initialize(settings: Rails.application.config.x.auth0, app_origin: Rails.application.config.x.app_origin,
    authentication: AuthenticationService.new(settings: settings))
    @settings = settings
    @app_origin = app_origin
    @authentication = authentication
  end

  def start(return_to:, locale:)
    raise Failed, "Auth0 is not configured" if [@settings.issuer, @settings.client_id, @settings.client_secret].any?(&:blank?)

    state, nonce, verifier = Array.new(3) { SecureRandom.urlsafe_base64(32) }
    url = auth0_url("authorize", response_type: "code", client_id: @settings.client_id, redirect_uri: callback_url,
      scope: "openid profile email", state: state, nonce: nonce, ui_locales: UI_LOCALES[locale],
      code_challenge: Base64.urlsafe_encode64(Digest::SHA256.digest(verifier), padding: false), code_challenge_method: "S256")
    Request.new(url: url, pending: { "state" => state, "nonce" => nonce, "verifier" => verifier,
      "return_to" => return_path(return_to), "locale" => locale == "en" ? "en" : "es" })
  end

  # Raises Failed unless the callback answers the sign-in in progress.
  def check_state!(pending:, state:)
    raise Failed, "no sign-in in progress" unless pending
    unless state && ActiveSupport::SecurityUtils.secure_compare(state, pending.fetch("state"))
      raise Failed, "state does not match"
    end
  end

  # Returns the verified identity of a callback whose state was checked, or
  # raises Failed.
  def finish(pending:, code:, error:)
    raise Failed, "Auth0 returned #{error.first(100).inspect}" if error
    raise Failed, "code is missing" if code.blank?

    @authentication.call(token: id_token(code, pending.fetch("verifier")), nonce: pending.fetch("nonce"))
  rescue AuthenticationService::InvalidToken, Auth0Http::Unavailable => failure
    raise Failed, failure.message
  end

  # Ends the Auth0 session too, so signing in asks for the password again.
  def sign_out_url
    auth0_url("v2/logout", client_id: @settings.client_id, returnTo: @app_origin)
  end

  private

  def return_path(path)
    return "/" unless path&.match?(RETURN_PATH) && ActiveSupport::JSON.encode(path).bytesize <= RETURN_PATH_BYTES

    path
  end

  def callback_url = "#{@app_origin}#{CALLBACK_PATH}"

  def auth0_url(path, **query)
    URI.join(@settings.issuer, path).tap { |uri| uri.query = query.compact.to_query }.to_s
  end

  def id_token(code, verifier)
    response = Auth0Http.request(@settings.issuer, Net::HTTP::Post, "oauth/token", timeout: TOKEN_TIMEOUT, body: {
      grant_type: "authorization_code", client_id: @settings.client_id, client_secret: @settings.client_secret,
      code: code, code_verifier: verifier, redirect_uri: callback_url
    })
    raise Failed, "Auth0 refused the code (#{response.code})" unless response.is_a?(Net::HTTPSuccess)

    body = JSON.parse(response.body.to_s)
    body.is_a?(Hash) && body["id_token"].is_a?(String) ? body["id_token"] : raise(Failed, "Auth0 sent no ID token")
  rescue JSON::ParserError
    raise Failed, "Auth0 sent no ID token", cause: nil
  end
end
