require "test_helper"

class IngredientShoppingFlowTest < ActionDispatch::IntegrationTest
  test "buying fields set through the ingredient API drive the shopping preview" do
    post "/meals", params: { name: "Tuna salad", servings: 2, meal_types: ["lunch"], ingredients: [
      { name: "Mayonnaise", quantity: "½", unit: "cup" },
      { name: "Mayonnaise", quantity: 2, unit: "tablespoon" },
      { name: "Tuna", quantity: 280, unit: "g" },
      { name: "Onion", quantity: "1/2", unit: "piece" }
    ] }, as: :json
    assert_response :created
    meal = Meal.find(response.parsed_body.dig("data", "id"))
    mayo, tuna, onion = %w[mayonnaise tuna onion].map { |name| Ingredient.find_by!(normalized_name: name) }
    assert_equal %w[volume weight piece], [mayo, tuna, onion].map(&:buy_by)

    menu = create_menu(Date.new(2026, 11, 16), people_count: 6)
    schedule_meal(menu, meal, weekday: :monday, meal_type: :lunch)
    items = preview(menu)
    assert_equal ["450", "ml"], items[mayo.id].values_at("quantity", "unit")
    assert_equal ["840", "g"], items[tuna.id].values_at("quantity", "unit")
    assert_equal ["2", "piece"], items[onion.id].values_at("quantity", "unit")

    patch "/ingredients/#{tuna.id}", params: { buy_by: "package", package_name: "can", package_size: 140, package_size_unit: "g" }, as: :json
    assert_response :ok
    patch "/ingredients/#{mayo.id}", params: { buy_by: "package", package_name: "jar", package_size: 390, package_size_unit: "g" }, as: :json
    assert_response :ok
    items = preview(menu)
    assert_equal ["6", "package", "can", "calculated"], items[tuna.id].values_at("quantity", "unit", "package_name", "status")
    assert_equal [nil, [{ "quantity" => "6", "unit" => "tablespoon" }, { "quantity" => "1.5", "unit" => "cup" }], "grams_per_ml"],
      items[mayo.id].values_at("quantity", "leftovers", "missing_equivalence")

    patch "/ingredients/#{mayo.id}", params: { grams_per_ml: "0.866667" }, as: :json
    assert_equal ["1", "approximate"], preview(menu)[mayo.id].values_at("quantity", "status")
    assert_equal ["0.5", "piece"], MealSerializer.row(meal.reload.meal_ingredients.last).values_at(:quantity, :unit)
  end

  private

  def preview(menu)
    get "/menus/#{menu.id}/shopping_preview", as: :json
    assert_response :ok
    response.parsed_body.dig("data", "items").index_by { |item| item["ingredient_id"] }
  end
end
