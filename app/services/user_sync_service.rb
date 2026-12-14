# Updates the local user from a verified token identity.
class UserSyncService
  def call(identity:)
    key = { issuer: identity.issuer, subject: identity.subject }
    profile = { email: identity.email, email_verified: identity.email_verified, name: identity.name }

    user = User.find_by(key) || User.create_or_find_by!(key) do |new_user|
      new_user.assign_attributes(profile)
    end
    user.assign_attributes(profile)
    user.save! if user.changed?
    user
  end
end
