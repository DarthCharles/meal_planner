# The household's settings.
class SettingsSerializer
  def self.call(settings) = { default_people_count: settings.default_people_count }
end
