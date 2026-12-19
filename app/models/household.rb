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

  # Serialize writes for this household while allowing foreign-key checks.
  # Reloading under the lock also clears associations cached before the write.
  def with_write_lock
    self.class.transaction(requires_new: true) do |transaction|
      reload(lock: "FOR NO KEY UPDATE")
      yield transaction
    end
  end
end
