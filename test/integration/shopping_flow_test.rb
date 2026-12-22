# frozen_string_literal: true

require "test_helper"

# A household's shopping through the HTTP API: buying answers, recipes, menus,
# the shared list, the changes that make it stale, and refreshes that keep the
# checks.
class ShoppingFlowTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  setup { travel_to Time.utc(2026, 11, 13, 12) } # Friday; the next week starts 2026-11-16

  test "an answer about rice drives its line, and a new answer makes the list stale until refreshed" do
    rice = create_listed_ingredient("Rice", name_es: "Arroz", shopping_category: "pantry", grams_per_cup: 185)
    answer_buying(rice.id, buy_by: "package", package_name: "bag", package_size: 1, package_size_unit: "kg", brand: "Verde Valle")
    meal = save_meal(name: "Rice bowl", servings: 1, meal_types: ["dinner"], ingredients: [
      { name: "Arroz", quantity: 200, unit: "g" }, { name: "Arroz", quantity: 1, unit: "cup" }
    ])
    menu = create_menu(Date.new(2026, 11, 16))
    schedule_meal(menu, household.meals.find(meal), weekday: :monday)
    path = "/api/menus/#{menu.id}/shopping_list"

    post path, as: :json
    assert_response :created
    assert_equal ["1", "package", "bag", "Verde Valle", true],
      list_items[rice.id].values_at("quantity", "unit", "package_name", "brand", "approximate")

    answer_buying(rice.id, buy_by: "weight")
    get path, headers: { "If-None-Match" => '"1"' }
    assert_response :ok
    assert_equal ['"1-stale"', true], [response.headers["ETag"], response.parsed_body.dig("data", "stale")]

    post "#{path}/refresh", as: :json
    assert_response :ok
    assert_equal [2, false], response.parsed_body.fetch("data").values_at("version", "stale")
    assert_equal ["400", "g", nil, nil, true],
      list_items[rice.id].values_at("quantity", "unit", "package_name", "brand", "approximate")
  end

  test "recipes and buying answers drive a generated menu's shared list through a slot change and a refresh" do
    tuna_salad = save_meal(name: "Tuna salad", servings: 2, meal_types: ["lunch"], ingredients: [
      { name: "Mayonnaise", quantity: "½", unit: "cup" },
      { name: "Mayonnaise", quantity: 2, unit: "tablespoon" },
      { name: "Tuna", quantity: 280, unit: "g" },
      { name: "Onion", quantity: "1/2", unit: "piece" }
    ])
    save_meal(name: "Oatmeal", servings: 1, meal_types: ["breakfast"], ingredients: [{ name: "Oats", quantity: 50, unit: "g" }])
    save_meal(name: "Rice bowl", servings: 1, meal_types: ["dinner"], ingredients: [{ name: "Rice", quantity: 100, unit: "g" }])
    mayo, tuna, onion = %w[mayonnaise tuna onion].map { |name| Ingredient.find_by!(normalized_name_es: name) }
    menu = Menu.find(create_week)

    answer_buying(tuna.id, buy_by: "package", package_name: "can", package_size: 140, package_size_unit: "g")
    answer_buying(mayo.id, buy_by: "package", package_name: "jar", package_size: 390, package_size_unit: "g", grams_per_cup: 100)
    answer_buying(onion.id, buy_by: "piece")

    # One meal per type, so Tuna salad fills every lunch, for two people.
    lunches = menu.slots.select { |slot| slot.meal_type == "lunch" }.sort_by(&:weekday)
    assert_equal [tuna_salad] * 7, lunches.map(&:meal_id)
    items = preview_items(menu.id)
    assert_equal ["14", "package", "can", false], items[tuna.id].values_at("quantity", "unit", "package_name", "approximate")
    assert_equal ["2", true], items[mayo.id].values_at("quantity", "approximate")
    assert_equal ["4", "piece"], items[onion.id].values_at("quantity", "unit")

    post "/api/menus/#{menu.id}/shopping_list", as: :json
    assert_response :created
    assert_equal '"1"', response.headers["ETag"]
    tuna_item = list_items[tuna.id]
    get "/api/menus/#{menu.id}/shopping_list", headers: { "If-None-Match" => '"1"' }
    assert_response :not_modified

    patch "/api/menus/#{menu.id}/shopping_list/items/#{tuna_item["id"]}", params: { checked: true }, as: :json
    assert_response :ok
    assert_equal [2, "14", "package"], [response.parsed_body.dig("data", "version"),
      *response.parsed_body.dig("data", "item").values_at("checked_quantity", "checked_unit")]

    pasta = save_meal(name: "Pasta", servings: 1, meal_types: ["lunch"], ingredients: [{ name: "Pasta", quantity: 200, unit: "g" }])
    get "/api/menus/#{menu.id}/slots/#{lunches.first.id}/options", as: :json
    assert_equal [pasta], response.parsed_body.dig("data", "replacements").pluck("id")
    patch "/api/menus/#{menu.id}/slots/#{lunches.first.id}", params: { expected_meal_id: tuna_salad, meal_id: pasta }, as: :json
    assert_response :ok

    get "/api/menus/#{menu.id}/shopping_list", headers: { "If-None-Match" => '"2"' }
    assert_response :ok
    assert_equal ['"2-stale"', 2, true], [response.headers["ETag"], *response.parsed_body.fetch("data").values_at("version", "stale")]

    post "/api/menus/#{menu.id}/shopping_list/refresh", as: :json
    assert_response :ok
    assert_equal ['"3"', 3, false], [response.headers["ETag"], *response.parsed_body.fetch("data").values_at("version", "stale")]
    items = response.parsed_body.dig("data", "items").index_by { |item| item["ingredient_id"] }
    assert_equal [tuna_item["id"], "12", "14", true], items[tuna.id].values_at("id", "quantity", "checked_quantity", "in_menu")
    assert items[tuna.id]["checked_at"], "a smaller amount keeps the check"
    assert_equal ["400", "g", nil], items[Ingredient.find_by!(normalized_name_es: "pasta").id].values_at("quantity", "unit", "checked_at")
    assert_equal "3", items[onion.id]["quantity"]
  end

  private

  def save_meal(**document)
    post "/api/meals", params: document, as: :json
    assert_response :created
    response.parsed_body.dig("data", "id")
  end

  def answer_buying(ingredient_id, **answer)
    put "/api/ingredients/#{ingredient_id}/buying", params: answer, as: :json
    assert_response :ok
  end

  def create_week
    post "/api/menus", params: { week_start: "2026-11-16", people_count: 2 }, as: :json
    assert_response :created
    response.parsed_body.dig("data", "id")
  end

  def preview_items(menu_id)
    get "/api/menus/#{menu_id}/shopping_preview", as: :json
    assert_response :ok
    response.parsed_body.dig("data", "items").index_by { |item| item["ingredient_id"] }
  end

  def list_items
    response.parsed_body.dig("data", "items").index_by { |item| item["ingredient_id"] }
  end
end
