# Syncs a signed-in identity's profile with its existing account, and records
# when an invited member first signs in. Returns nil without an account.
class UserSyncService
  def call(identity:)
    account = User.with_active_account.where(issuer: identity.issuer, subject: identity.subject)
    user = account.take
    return unless user

    attributes = { email: identity.email, email_verified: identity.email_verified, name: identity.name }
    user.assign_attributes(attributes)
    return user unless user.changed? || user.membership.invited?

    user.membership.household.with_write_lock do
      current_user = account.find_by(id: user.id)
      next unless current_user

      current_user.assign_attributes(attributes)
      save_profile(current_user)
      membership = current_user.membership
      membership.update_column(:joined_at, Time.current) if membership.invited?
      current_user
    end
  rescue ActiveRecord::RecordNotFound
    nil
  end

  private

  def save_profile(user)
    User.transaction(requires_new: true) { user.save! } if user.changed?
  rescue ActiveRecord::RecordNotUnique
    raise unless user.email_changed? && User.where.not(id: user.id).exists?(email: user.email)

    user.email = user.email_in_database
    user.save! if user.changed?
    Rails.logger.warn("Profile email sync skipped for user #{user.id}")
  end
end
