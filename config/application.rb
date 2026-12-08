require_relative "boot"

require "rails"
require "active_model/railtie"
require "active_job/railtie"
require "active_record/railtie"
require "action_controller/railtie"
require "action_cable/engine"
require "rails/test_unit/railtie"

# Require the gems listed in Gemfile, including any gems
# you've limited to :test, :development, or :production.
Bundler.require(*Rails.groups)

module MealPlanner
  class Application < Rails::Application
    config.load_defaults 8.1

    # Settings in config/environments/* take precedence over those specified here.
    config.api_only = true
    config.action_cable.mount_path = "/cable"
    config.i18n.available_locales = %i[en es]
    config.i18n.default_locale = :en

    # Controllers read JSON bodies through `params`: keep nulls in arrays and
    # do not nest a copy of the body under the controller's name.
    config.action_dispatch.perform_deep_munge = false
    config.action_controller.wrap_parameters_by_default = false
  end
end
