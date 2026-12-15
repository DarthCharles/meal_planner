# The user's single household and their role in it.
class Membership < ApplicationRecord
  belongs_to :household
  belongs_to :user

  validates :role, inclusion: { in: %w[owner member] }
  validates :joined_at, presence: true

  def owner? = role == "owner"
end
