# Starts new households with a default of two people.
class DefaultHouseholdPeopleCountToTwo < ActiveRecord::Migration[8.1]
  def change
    change_column_default :household_settings, :default_people_count, from: 1, to: 2
  end
end
