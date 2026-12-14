# frozen_string_literal: true

require "test_helper"

# One household week through the HTTP API: recipes and buying fields, a
# generated menu, the shared list, a slot change that makes it stale, and a
# refresh that keeps the checks.
class ShoppingFlowTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  setup { travel_to Time.utc(2026, 11, 13, 12) } # Friday; the next week starts 2026-11-16

  test "recipes and buying fields drive a generated menu's shared list through a slot change and a refresh" do
    tuna_salad = save_meal(name: "Tuna salad", servings: 2, meal_types: ["lunch"], ingredients: [
      { name: "Mayonnaise", quantity: "½", unit: "cup" },
      { name: "Mayonnaise", quantity: 2, unit: "tablespoon" },
      { name: "Tuna", quantity: 280, unit: "g" },
      { name: "Onion", quantity: "1/2", unit: "piece" }
    ])
    save_meal(name: "Oatmeal", servings: 1, meal_types: ["breakfast"], ingredients: [{ name: "Oats", quantity: 50, unit: "g" }])
    save_meal(name: "Rice bowl", servings: 1, meal_types: ["dinner"], ingredients: [{ name: "Rice", quantity: 100, unit: "g" }])
    mayo, tuna, onion = %w[mayonnaise tuna onion].map { |name| Ingredient.find_by!(normalized_name: name) }
    assert_equal %w[volume weight piece], [mayo, tuna, onion].map(&:buy_by)
    menu = Menu.find(create_week)

    patch "/ingredients/#{tuna.id}", params: { buy_by: "package", package_name: "can", package_size: 140, package_size_unit: "g" }, as: :json
    assert_response :ok
    patch "/ingredients/#{mayo.id}", params: { buy_by: "package", package_name: "jar", package_size: 390, package_size_unit: "g" }, as: :json
    assert_response :ok
    assert_equal [nil, "grams_per_ml"], preview_items(menu.id)[mayo.id].values_at("quantity", "missing_equivalence")
    patch "/ingredients/#{mayo.id}", params: { grams_per_ml: "0.866667" }, as: :json
    assert_response :ok

    # One meal per type, so Tuna salad fills every lunch, for two people.
    lunches = menu.slots.select { |slot| slot.meal_type == "lunch" }.sort_by(&:weekday)
    assert_equal [tuna_salad] * 7, lunches.map(&:meal_id)
    items = preview_items(menu.id)
    assert_equal ["14", "package", "can", "calculated"], items[tuna.id].values_at("quantity", "unit", "package_name", "status")
    assert_equal ["3", "approximate"], items[mayo.id].values_at("quantity", "status")
    assert_equal ["4", "3.5"], items[onion.id].values_at("quantity", "needed_quantity")

    post "/menus/#{menu.id}/shopping_list", as: :json
    assert_response :created
    assert_equal '"1"', response.headers["ETag"]
    tuna_item = list_items[tuna.id]
    get "/menus/#{menu.id}/shopping_list", headers: { "If-None-Match" => '"1"' }
    assert_response :not_modified

    patch "/menus/#{menu.id}/shopping_list/items/#{tuna_item["id"]}", params: { checked: true }, as: :json
    assert_response :ok
    assert_equal [2, "14", "package"], [response.parsed_body.dig("data", "version"),
      *response.parsed_body.dig("data", "item").values_at("checked_quantity", "checked_unit")]

    pasta = save_meal(name: "Pasta", servings: 1, meal_types: ["lunch"], ingredients: [{ name: "Pasta", quantity: 200, unit: "g" }])
    get "/menus/#{menu.id}/slots/#{lunches.first.id}/options", as: :json
    assert_equal [pasta], response.parsed_body.dig("data", "replacements").pluck("id")
    patch "/menus/#{menu.id}/slots/#{lunches.first.id}", params: { expected_meal_id: tuna_salad, meal_id: pasta }, as: :json
    assert_response :ok

    get "/menus/#{menu.id}/shopping_list", headers: { "If-None-Match" => '"2"' }
    assert_response :ok
    assert_equal ['"2-stale"', 2, true], [response.headers["ETag"], *response.parsed_body.fetch("data").values_at("version", "stale")]

    post "/menus/#{menu.id}/shopping_list/refresh", as: :json
    assert_response :ok
    assert_equal ['"3"', 3, false], [response.headers["ETag"], *response.parsed_body.fetch("data").values_at("version", "stale")]
    items = response.parsed_body.dig("data", "items").index_by { |item| item["ingredient_id"] }
    assert_equal [tuna_item["id"], "12", "14", true], items[tuna.id].values_at("id", "quantity", "checked_quantity", "in_menu")
    assert items[tuna.id]["checked_at"], "a smaller amount keeps the check"
    assert_equal ["400", "g", nil], items[Ingredient.find_by!(normalized_name: "pasta").id].values_at("quantity", "unit", "checked_at")
    assert_equal "3", items[onion.id]["quantity"]
  end

  private

  def save_meal(**document)
    post "/meals", params: document, as: :json
    assert_response :created
    response.parsed_body.dig("data", "id")
  end

  def create_week
    post "/menus", params: { week_start: "2026-11-16", people_count: 2 }, as: :json
    assert_response :created
    response.parsed_body.dig("data", "id")
  end

  def preview_items(menu_id)
    get "/menus/#{menu_id}/shopping_preview", as: :json
    assert_response :ok
    response.parsed_body.dig("data", "items").index_by { |item| item["ingredient_id"] }
  end

  def list_items
    response.parsed_body.dig("data", "items").index_by { |item| item["ingredient_id"] }
  end
end
