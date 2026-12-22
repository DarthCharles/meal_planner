# frozen_string_literal: true

require "test_helper"

class ReferenceDataControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  test "reference endpoints return catalog codes and positions" do
    get "/api/meal_types", as: :json
    assert_response :ok
    assert_equal [{ "code" => "breakfast", "position" => 0 }, { "code" => "lunch", "position" => 1 },
      { "code" => "dinner", "position" => 2 }], response.parsed_body.fetch("data")

    get "/api/units", as: :json
    units = response.parsed_body.fetch("data")
    assert_equal Unit::CODES, units.pluck("code")
    assert_includes units, { "code" => "cup", "position" => 6, "dimension" => "volume", "base_unit" => "ml", "factor" => 240 }
    assert_includes units, { "code" => "package", "position" => 8, "dimension" => "package", "base_unit" => "package", "factor" => nil }

    get "/api/shopping_categories", as: :json
    assert_equal ShoppingCategory.catalog.as_json, response.parsed_body.fetch("data")
  end
end
