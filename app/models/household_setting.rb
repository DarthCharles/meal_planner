# One persistent set of defaults per household.
class HouseholdSetting < ApplicationRecord
  belongs_to :household, inverse_of: :setting

  validates :default_people_count, numericality: { only_integer: true, in: Menu::PEOPLE_COUNT }
end
