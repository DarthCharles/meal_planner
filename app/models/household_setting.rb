# The household's settings: one row (D20). When households arrive (D11) the row
# becomes the household.
class HouseholdSetting < ApplicationRecord
  validates :default_people_count, numericality: { only_integer: true, in: Menu::PEOPLE_COUNT }

  def self.current = order(:created_at).first || create!
end
