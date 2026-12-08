ENV["RAILS_ENV"] ||= "test"
require_relative "../config/environment"
require "rails/test_help"
Dir[File.join(__dir__, "support/**/*.rb")].each { |file| require file }

class ActiveSupport::TestCase
  # Keep local verification from competing with active development for CPU.
  parallelize(workers: 1)

  fixtures :all

  include Builders
end
