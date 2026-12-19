# The household's settings.
class SettingsController < ApplicationController
  def show
    render json: { data: SettingsSerializer.call(current_household.setting) }
  end

  # Fields left out keep their values.
  def update
    return show unless params.key?(:default_people_count)

    count = integer_param(:default_people_count)
    settings = current_household.with_write_lock do
      setting = current_household.setting
      setting.update!(default_people_count: count)
      setting
    end
    render json: { data: SettingsSerializer.call(settings) }
  end
end
