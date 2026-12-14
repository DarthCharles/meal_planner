# Verifies an Auth0 access token and extracts its identity and profile.
class AuthenticationService
  Identity = Data.define(:issuer, :subject, :email, :email_verified, :name)

  def initialize(settings: Rails.application.config.x.auth0, environment: Rails.env, keys: Auth0KeyCache.instance)
    @issuer = settings.issuer
    @audience = settings.audience
    @client_ids = [settings.spa_client_id]
    @client_ids << settings.postman_client_id if environment.development?
    @client_ids = @client_ids.compact
    @namespace = settings.claims_namespace.delete_suffix("/")
    @keys = keys
  end

  def call(token:)
    token = token.to_s[/\A[\w-]+\.[\w-]+\.[\w-]+\z/]
    reject_token unless token && @issuer && @audience && @client_ids.any?

    # Check claims before fetching keys, then verify the signature before using them.
    claims, header = JWT.decode(token, nil, false, strict_base64url: true)
    reject_token unless claims.is_a?(Hash)
    reject_token unless header["alg"] == "RS256" && header["kid"].is_a?(String) && header["kid"].present?
    reject_token unless claims["iss"] == @issuer && @client_ids.include?(claims["azp"])
    audiences = Array(claims["aud"])
    reject_token unless audiences.include?(@audience) && (audiences & @client_ids).empty?
    reject_token unless claims["sub"].is_a?(String) && claims["sub"].present?
    reject_token unless claims["exp"].is_a?(Numeric) && claims["exp"] > Time.now.to_f
    if claims.key?("nbf")
      reject_token unless claims["nbf"].is_a?(Numeric) && claims["nbf"] <= Time.now.to_f
    end

    key = @keys.fetch(issuer: @issuer, kid: header["kid"])
    reject_token unless key

    verified_claims, = JWT.decode(token, key, true, algorithm: "RS256", strict_base64url: true, iss: @issuer, verify_iss: true,
      aud: @audience, verify_aud: true,
      required_claims: %w[exp sub])

    identity_from(verified_claims)
  rescue JWT::DecodeError
    reject_token
  end

  private

  def reject_token
    raise ApplicationError.unauthenticated(:unauthenticated)
  end

  def identity_from(claims)
    Identity.new(
      issuer: @issuer,
      subject: claims.fetch("sub"),
      email: string_claim(claims["#{@namespace}/email"]),
      email_verified: claims["#{@namespace}/email_verified"] == true,
      name: string_claim(claims["#{@namespace}/name"]) || string_claim(claims["name"])
    )
  end

  def string_claim(value)
    value if value.is_a?(String)
  end
end
