require "test_helper"

class MealsIngredientsControllerTest < ActionDispatch::IntegrationTest
  test "selects ingredients by id, matches names by folded identity, and creates new names once" do
    egg = create_ingredient("Egg", buy_by: "piece")
    tuna = create_ingredient("Tuna", buy_by: "package", package_name: "can", package_size: 140, package_size_unit: "g")
    assert_difference "Ingredient.count", 1 do
      post "/meals", params: { servings: 1, meal_types: ["breakfast"], name: "Breakfast plate",
        ingredients: [
          { ingredient_id: egg.id, quantity: 2, unit: "piece" },
          { name: " TUNA ", quantity: "½", unit: "package" },
          { name: "Potato", quantity: "1 1/2", unit: "KG", note: " peeled ", shopping_category: "produce" },
          { name: "potato", quantity: 1, unit: "piece" }
        ] }, as: :json
    end
    assert_response :ok
    rows = response.parsed_body.dig("data", "ingredients")
    potato = Ingredient.find_by!(normalized_name: "potato")
    assert_equal [egg.id, tuna.id, potato.id, potato.id], rows.pluck("ingredient_id")
    assert_equal [["2", "piece"], ["0.5", "package"], ["1.5", "kg"], ["1", "piece"]], rows.map { |row| row.values_at("quantity", "unit") }
    assert_equal [0, 1, 2, 3], rows.pluck("position")
    assert_equal ["can", "peeled"], [rows[1]["package_name"], rows[2]["note"]]
    assert_equal %w[weight produce], [potato.buy_by, potato.shopping_category]
    assert_equal ["package", "can", 140], [tuna.reload.buy_by, tuna.package_name, tuna.package_size]
  end

  test "invalid rows return field errors and roll back the entire update" do
    egg = create_ingredient("Egg", buy_by: "piece")
    meal = create_meal("Breakfast", :breakfast, preferred_days: %i[monday])
    original = add_recipe_row(meal, egg, 2, :piece)
    invalid_rows = [
      { ingredient_id: SecureRandom.uuid_v7, quantity: 1, unit: "g" },
      { ingredient_id: egg.id, name: "Egg", quantity: 1, unit: "g" },
      { name: " ", quantity: 1, unit: "g" },
      { ingredient_id: egg.id, quantity: 0, unit: "g" },
      { ingredient_id: egg.id, quantity: "1/1001", unit: "g" },
      { ingredient_id: egg.id, quantity: 1, unit: "can" },
      { ingredient_id: egg.id, quantity: 1, unit: "package" },
      { name: "New package", quantity: 1, unit: "package" },
      { ingredient_id: egg.id, quantity: 1, unit: "g", note: 5 },
      { name: "Shrimp", quantity: 1, unit: "g", shopping_category: "seafood" }
    ]
    invalid_rows.each do |row|
      assert_no_difference ["Ingredient.count", "MealIngredient.count"] do
        put "/meals/#{meal.id}", params: { name: "Changed", preferred_days: ["friday"], meal_types: ["dinner"],
          ingredients: [{ name: "New draft", quantity: 1, unit: "g" }, { ingredient_id: egg.id, quantity: 1, unit: "g" }, row] },
          as: :json
      end
      assert_response :unprocessable_content
      assert response.parsed_body.dig("errors", "ingredients").present?, row.inspect
      assert_equal ["Breakfast", %w[monday], ["breakfast"]], [meal.reload.name, meal.preferred_days, meal.meal_types]
      assert_equal [original.id], meal.meal_ingredients.pluck(:id)
    end
  end

  test "failed creation leaves neither a meal nor draft ingredients" do
    assert_no_difference ["Meal.count", "Ingredient.count"] do
      post "/meals", params: { servings: 1, meal_types: ["breakfast"], name: "Breakfast",
        ingredients: [{ name: "New draft", quantity: 1, unit: "g" }, { name: "Invalid", quantity: -1, unit: "g" }] },
        as: :json
    end
    assert_response :unprocessable_content
  end

  test "an empty ingredient array clears the recipe and non-arrays are rejected" do
    meal = create_meal("Breakfast", :breakfast)
    add_recipe_row(meal, "Egg", 2, :piece)
    [nil, "Egg", { name: "Egg" }, ["Egg"]].each do |ingredients|
      put "/meals/#{meal.id}", params: { ingredients: ingredients }, as: :json
      assert_response :unprocessable_content
      assert response.parsed_body.dig("errors", "ingredients").present?, ingredients.inspect
    end
    put "/meals/#{meal.id}", params: { ingredients: [] }, as: :json
    assert_response :ok
    assert_empty meal.reload.meal_ingredients
  end
end
