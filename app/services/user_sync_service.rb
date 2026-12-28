# Resolves a verified login to its account or creates its first household.
# A known login with an inactive account cannot provision a new one.
class UserSyncService
  class EmailInUse < StandardError; end
  class Failed < StandardError; end

  def call(identity:, locale: nil)
    login = User.where(issuer: identity.issuer, subject: identity.subject)
    attributes = { email: identity.email, email_verified: identity.email_verified, name: identity.name }
    user = login.with_active_account.take
    return sync_account(user, attributes) if user

    # A login found here may have committed since the active-account lookup.
    with_known_login(login) { |account| return sync_account(account, attributes) }

    raise Failed, "a new login had no email claim" if identity.email.blank?

    create_account(login, attributes, locale)
  end

  private

  def create_account(login, attributes, locale)
    User.transaction(requires_new: true) do
      user = login.create!(attributes)
      household = Household.create!(name: household_name(user, locale))
      household.memberships.create!(user: user, role: "owner", joined_at: Time.current)
      user
    end
  rescue ActiveRecord::RecordNotUnique
    # Both the login and the normalized email are unique. The same login
    # takes precedence, including a member whose invitation just committed.
    with_known_login(login) { |account| return sync_account(account, attributes) }

    raise EmailInUse, cause: nil if User.exists?(email: attributes.fetch(:email))

    raise Failed, "an account provisioning conflict could not be resolved", cause: nil
  end

  # Yields nil for a known inactive login and does not yield for an unknown one.
  def with_known_login(login)
    known_id = login.pick(:id)
    yield login.with_active_account.find_by(id: known_id) if known_id
  end

  def household_name(user, locale)
    name = user.name&.strip
    name = nil if name.blank? || name.casecmp?(user.email)
    if locale == "en"
      name ? "#{name}'s household" : "My household"
    else
      name ? "Hogar de #{name}" : "Mi hogar"
    end
  end

  def sync_account(user, attributes)
    return unless user

    membership = user.membership
    user.assign_attributes(attributes)
    return user unless user.changed? || membership.invited?

    membership.household.with_write_lock do
      current_user = User.with_active_account.find_by(id: user.id)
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

  def save_profile(user)
    User.transaction(requires_new: true) { user.save! } if user.changed?
  rescue ActiveRecord::RecordNotUnique
    raise unless user.email_changed? && User.where.not(id: user.id).exists?(email: user.email)

    user.email = user.email_in_database
    user.save! if user.changed?
    Rails.logger.warn("Profile email sync skipped for user #{user.id}")
  end
end
