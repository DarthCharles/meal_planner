# The boundary for a household's recipes, menus, settings, and members.
class Household < ApplicationRecord
  has_many :memberships
  has_many :meals
  has_many :ingredients
  has_many :menus
  has_one :setting, class_name: "HouseholdSetting", inverse_of: :household

  scope :active, -> { where(deleted_at: nil) }

  normalizes :name, with: ->(name) { name.strip }
  validates :name, presence: true

  after_create { create_setting! }
end
