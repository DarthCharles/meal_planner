# A local user identified by their Auth0 issuer and subject.
class User < ApplicationRecord
  has_one :membership

  normalizes :email, with: ->(email) { email.strip.downcase }

  scope :active, -> { where(deleted_at: nil) }

  scope :with_active_account, -> {
    eager_load(membership: :household)
      .merge(Household.active)
      .merge(Membership.active)
      .merge(User.active)
      .where.not(memberships: { id: nil })
  }
end
