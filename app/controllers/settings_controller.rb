# The household's settings (D20).
class SettingsController < ApplicationController
  def show
    render json: { data: SettingsSerializer.call(HouseholdSetting.current) }
  end

  # Fields left out keep their values.
  def update
    settings = HouseholdSetting.current
    settings.update!(default_people_count: integer_param(:default_people_count)) if params.key?(:default_people_count)
    render json: { data: SettingsSerializer.call(settings) }
  end
end
