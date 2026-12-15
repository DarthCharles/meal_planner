# The household's settings.
class SettingsController < ApplicationController
  def show
    render json: { data: SettingsSerializer.call(current_household.setting) }
  end

  # Fields left out keep their values.
  def update
    settings = current_household.setting
    settings.update!(default_people_count: integer_param(:default_people_count)) if params.key?(:default_people_count)
    render json: { data: SettingsSerializer.call(settings) }
  end
end
