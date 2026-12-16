# Syncs a verified token's profile with an existing account.
class UserSyncService
  def call(identity:)
    user = User.with_active_account.find_by(issuer: identity.issuer, subject: identity.subject)
    return unless user

    user.assign_attributes(email: identity.email, email_verified: identity.email_verified, name: identity.name)
    user.save! if user.changed?
    user
  end
end
