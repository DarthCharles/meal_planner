ENV["RAILS_ENV"] ||= "test"
require_relative "../config/environment"
require "rails/test_help"

class ActiveSupport::TestCase
  # Keep local verification from competing with active development for CPU.
  parallelize(workers: 1)

  # IDs for a meal save request, which requires at least one meal type.
  def meal_type_ids(*descriptions)
    (descriptions.presence || ["dinner"]).map { |description| MealType.find_or_create_by!(description: description).id }
  end
end
