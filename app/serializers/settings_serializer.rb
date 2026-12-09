# The household's settings.
class SettingsSerializer < ApplicationResource
  typelize_from HouseholdSetting
  attributes :default_people_count
end
