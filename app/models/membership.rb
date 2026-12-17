# The user's single household and their role in it.
class Membership < ApplicationRecord
  ROLES = %w[owner member].freeze
  STATUSES = %w[invited active].freeze

  belongs_to :household
  belongs_to :user

  scope :active, -> { where(deleted_at: nil) }
  scope :joined, -> { where.not(joined_at: nil) }
  scope :invited, -> { where(joined_at: nil) }
  scope :with_active_user, -> { joins(:user).merge(User.active).preload(:user) }
  scope :with_member_details, -> {
    active.with_active_user
      .order(Arel.sql("role = 'owner' DESC, joined_at IS NULL ASC, joined_at ASC"), :created_at, :id)
  }

  validates :role, inclusion: { in: ROLES }

  def owner? = role == "owner"
  def invited? = joined_at.nil?
  def status = invited? ? "invited" : "active"
end
