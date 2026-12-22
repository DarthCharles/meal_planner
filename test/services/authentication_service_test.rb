require "test_helper"

# Covers which ID tokens prove an identity.
class AuthenticationServiceTest < ActiveSupport::TestCase
  include AuthenticatedRequests

  NONCE = "expected-nonce"

  test "returns the identity of a valid token" do
    [{}, { "aud" => [CLIENT_ID, "other"], "azp" => CLIENT_ID }].each do |claims|
      assert_equal AuthenticationService::Identity.new(issuer: ISSUER, subject: SUBJECT,
        email: "cook@example.test", email_verified: true, name: "Test Cook"), verify(id_token({ "nonce" => NONCE, **claims }))
    end
  end

  test "rejects a wrong issuer, audience, expiry, nonce, subject, or authorized party" do
    [
      { "iss" => "https://wrong.example.test/" }, { "aud" => "other" }, { "aud" => nil },
      { "exp" => 1.second.ago.to_i }, { "exp" => nil },
      { "nonce" => "other" }, { "nonce" => nil }, { "sub" => "" }, { "sub" => nil },
      { "azp" => "other" }, { "aud" => [CLIENT_ID, "other"] }
    ].each do |claims|
      assert_rejected(id_token({ "nonce" => NONCE, **claims }), claims.inspect)
    end
  end

  test "rejects unsigned, symmetric, wrongly signed, unknown, and malformed tokens" do
    claims = { "nonce" => NONCE }
    [
      id_token(claims, key: nil, algorithm: "none"), id_token(claims, key: "x" * 32, algorithm: "HS256"),
      id_token(claims, key: ROTATED_KEY), id_token(claims, kid: "unknown"), id_token(claims, kid: nil), "a.b.c", ""
    ].each { |token| assert_rejected(token) }
  end

  private

  def verify(token)
    keys = Object.new
    keys.define_singleton_method(:fetch) { |issuer:, kid:| AuthenticatedRequests::KEY.public_key if issuer == ISSUER && kid == "current" }
    AuthenticationService.new(settings: SETTINGS, keys: keys).call(token: token, nonce: NONCE)
  end

  def assert_rejected(token, message = nil)
    assert_raises(AuthenticationService::InvalidToken, message) { verify(token) }
  end
end
