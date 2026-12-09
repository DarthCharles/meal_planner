# The household's settings: one row, created on first use by `current`.
class HouseholdSetting < ApplicationRecord
  validates :default_people_count, numericality: { only_integer: true, in: Menu::PEOPLE_COUNT }

  def self.current = order(:created_at).first || create!
end
