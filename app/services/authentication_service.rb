# Verifies an Auth0 ID token and extracts its identity and profile.
class AuthenticationService
  Identity = Data.define(:issuer, :subject, :email, :email_verified, :name)

  class InvalidToken < StandardError; end

  def initialize(settings: Rails.application.config.x.auth0, keys: Auth0KeyCache.instance)
    @issuer = settings.issuer
    @client_id = settings.client_id
    @keys = keys
  end

  # `nonce` is the value this browser's sign-in sent to Auth0.
  def call(token:, nonce:)
    claims, = JWT.decode(token, nil, true, algorithms: ["RS256"], strict_base64url: true,
      iss: @issuer, verify_iss: true, aud: @client_id, verify_aud: true,
      required_claims: %w[iss aud sub exp nonce]) do |header|
      header["kid"].is_a?(String) ? @keys.fetch(issuer: @issuer, kid: header["kid"]) : nil
    end

    reject("subject") unless claims["sub"].is_a?(String) && claims["sub"].present?
    reject("nonce") unless claims["nonce"].is_a?(String) &&
      ActiveSupport::SecurityUtils.secure_compare(claims["nonce"], nonce)
    # A token for several clients names the one it was issued to.
    reject("authorized party") if claims.fetch("azp", @client_id) != @client_id
    reject("authorized party") if Array(claims["aud"]).many? && !claims.key?("azp")

    Identity.new(issuer: @issuer, subject: claims["sub"], email: string_claim(claims["email"]),
      email_verified: claims["email_verified"] == true, name: string_claim(claims["name"]))
  rescue JWT::DecodeError => error
    reject(error.class.name)
  end

  private

  def reject(reason)
    raise InvalidToken, "invalid ID token (#{reason})", cause: nil
  end

  def string_claim(value)
    value if value.is_a?(String)
  end
end
