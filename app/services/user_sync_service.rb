# Syncs a verified token's profile with an existing account.
class UserSyncService
  def call(identity:)
    user = User.with_active_account.find_by(issuer: identity.issuer, subject: identity.subject)
    return unless user

    user.assign_attributes(email: identity.email, email_verified: identity.email_verified, name: identity.name)
    save_profile(user)
    user
  end

  private

  def save_profile(user)
    user.save! if user.changed?
  rescue ActiveRecord::RecordNotUnique
    raise unless user.email_changed? && User.where.not(id: user.id).exists?(email: user.email)

    user.email = user.email_in_database
    user.save! if user.changed?
    Rails.logger.warn("Profile email sync skipped for user #{user.id}")
  end
end
