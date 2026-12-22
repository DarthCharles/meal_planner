# Creates, finds, renews, and ends the sessions that keep browsers signed in.
class SessionService
  Result = Data.define(:token, :expires_at)
  LIFETIME = 2.weeks
  # A session is renewed at most this often, so most requests write nothing.
  RENEWAL_INTERVAL = 1.hour
  FORMAT = /\A[A-Za-z0-9_-]{43}\z/

  # Returns nil when the user's account ended before the session was created.
  # The lock keeps a household deletion from missing the new session.
  def start(user:)
    token = SecureRandom.urlsafe_base64(32)
    user.membership.household.with_write_lock do
      next unless User.with_active_account.exists?(id: user.id)

      Session.where(expires_at: ..Time.current).delete_all
      expires_at = LIFETIME.from_now
      Session.create!(user_id: user.id, digest: digest(token), expires_at: expires_at)
      Result.new(token: token, expires_at: expires_at)
    end
  rescue ActiveRecord::RecordNotFound
    nil
  end

  def find(token:)
    Session.with_active_account.find_by(digest: digest(token)) if valid?(token)
  end

  # Returns the new expiry, or nil when renewal is not due yet or the session
  # ended meanwhile. An update by ID cannot bring back a deleted session.
  def renew(session:)
    expires_at = LIFETIME.from_now
    return if session.expires_at >= expires_at - RENEWAL_INTERVAL

    updated = Session.where(id: session.id).update_all(expires_at: expires_at, updated_at: Time.current)
    expires_at if updated == 1
  end

  def end(token:)
    Session.where(digest: digest(token)).delete_all if valid?(token)
  end

  private

  # A cookie can carry any bytes, and matching invalid UTF-8 raises.
  def valid?(token) = token.is_a?(String) && token.valid_encoding? && FORMAT.match?(token)
  def digest(token) = Digest::SHA256.hexdigest(token)
end
