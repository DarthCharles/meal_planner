require "test_helper"

# Response shapes consumed by API clients that no single feature test owns.
class ApiContractTest < ActionDispatch::IntegrationTest
  test "reference endpoints return catalog codes and positions" do
    get "/meal_types", as: :json
    assert_response :ok
    assert_equal [{ "code" => "breakfast", "position" => 0 }, { "code" => "lunch", "position" => 1 },
      { "code" => "dinner", "position" => 2 }], response.parsed_body.fetch("data")

    get "/units", as: :json
    units = response.parsed_body.fetch("data")
    assert_equal Unit::CODES, units.pluck("code")
    assert_includes units, { "code" => "cup", "position" => 6, "dimension" => "volume", "base_unit" => "ml", "factor" => 240 }
    assert_includes units, { "code" => "package", "position" => 8, "dimension" => "package", "base_unit" => "package", "factor" => nil }

    get "/shopping_categories", as: :json
    assert_equal ShoppingCategory.catalog.as_json, response.parsed_body.fetch("data")
  end

  test "menu reads group slots into dated days and flag slots outside preferences or tags" do
    menu = create_menu(Date.new(2026, 10, 26))
    oats = create_meal("Oatmeal", :breakfast, preferred_days: %i[friday])
    tacos = create_meal("Tacos", :dinner)
    breakfast = schedule_meal(menu, oats, weekday: :monday, meal_type: :breakfast)
    lunch = schedule_meal(menu, tacos, weekday: :monday, meal_type: :lunch)

    get "/menus/#{menu.id}", as: :json
    assert_response :ok
    data = response.parsed_body.fetch("data")
    assert_equal %w[created_at days id people_count week_end week_start], data.keys.sort
    assert_equal ["2026-10-26", "2026-11-01", 1, menu.created_at.utc.iso8601(3)],
      data.values_at("week_start", "week_end", "people_count", "created_at")
    assert_equal [["monday", "2026-10-26"], ["sunday", "2026-11-01"]],
      [data["days"].first, data["days"].last].map { |day| day.values_at("weekday", "date") }
    slots = data.dig("days", 0, "slots")
    assert_equal [
      [breakfast.id, "breakfast", true, false, oats.id],
      [lunch.id, "lunch", false, true, tacos.id]
    ], slots.map { |slot| [*slot.values_at("id", "meal_type", "outside_preferred_days", "meal_type_mismatch"), slot.dig("meal", "id")] }
    assert_equal %w[id meal meal_type meal_type_mismatch outside_preferred_days], slots.first.keys.sort
    assert_equal [], data.dig("days", 1, "slots")
  end

  test "CORS preflight permits the local React client" do
    process :options, "/meals", headers: {
      "Origin" => "http://127.0.0.1:5173",
      "Access-Control-Request-Method" => "PUT",
      "Access-Control-Request-Headers" => "content-type"
    }
    assert_response :success
    assert_equal "http://127.0.0.1:5173", response.headers["Access-Control-Allow-Origin"]
    assert_includes response.headers.fetch("Access-Control-Allow-Methods"), "PUT"
  end
end
