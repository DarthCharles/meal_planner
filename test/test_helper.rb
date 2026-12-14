ENV["RAILS_ENV"] ||= "test"
require_relative "../config/environment"
require "rails/test_help"
Dir[File.join(__dir__, "support/**/*.rb")].each { |file| require file }

class ActiveSupport::TestCase
  # Keep local verification from competing with active development for CPU.
  parallelize(workers: 1)

  include Builders
end

Rails.application.config.x.auth0.tap do |settings|
  settings.issuer = AuthenticatedRequests::ISSUER
  settings.audience = AuthenticatedRequests::AUDIENCE
  settings.spa_client_id = AuthenticatedRequests::SPA
  settings.postman_client_id = AuthenticatedRequests::POSTMAN
  settings.claims_namespace = AuthenticatedRequests::NAMESPACE
end
