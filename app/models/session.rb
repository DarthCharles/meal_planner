# A browser that stays signed in, stored as the digest of its cookie's token.
class Session < ApplicationRecord
  belongs_to :user

  # Live sessions whose user still has an account, with everything a request
  # needs loaded in one query.
  scope :with_active_account, -> {
    eager_load(user: { membership: :household })
      .where(expires_at: Time.current.., users: { deleted_at: nil },
        memberships: { deleted_at: nil }, households: { deleted_at: nil })
      .where.not(memberships: { id: nil })
      .where.not(households: { id: nil })
  }
end
