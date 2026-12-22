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
    # The server's calendar: the scheduled task's "next week" and the earliest
    # week a client may plan. Client requests carry their own local dates.
    config.time_zone = ENV.fetch("APP_TIME_ZONE", "UTC")
    # The one origin browsers use: a proxy there serves the client and passes
    # /api and /cable to Rails with their paths unchanged.
    config.x.app_origin = ENV["APP_ORIGIN"].presence || ("http://127.0.0.1:5173" unless Rails.env.production?)
    config.action_cable.mount_path = "/cable"
    config.action_cable.allowed_request_origins = [config.x.app_origin]
    config.action_cable.allow_same_origin_as_host = false

    # API-only applications leave cookies out. APP_ORIGIN decides whether they
    # are secure, so write them even when the proxy reaches Rails over HTTP.
    config.middleware.use ActionDispatch::Cookies
    config.action_dispatch.always_write_cookie = true

    # Controllers read JSON bodies through `params`: keep nulls in arrays and
    # do not nest a copy of the body under the controller's name.
    config.action_dispatch.perform_deep_munge = false
    config.action_controller.wrap_parameters_by_default = false
  end
end
