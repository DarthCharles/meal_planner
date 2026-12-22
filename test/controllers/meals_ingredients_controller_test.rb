require "test_helper"

class MealsIngredientsControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  test "selects ingredients by id, matches names in either language and then additions, and adds new names once" do
    egg = create_listed_ingredient("Egg", name_es: "Huevo")
    tuna = create_listed_ingredient("Canned tuna", name_es: "Atún en lata", synonyms_es: ["Atún"], synonyms_en: ["Tuna"])
    create_buying(tuna, buy_by: "package", package_name: "can", package_size: 140, package_size_unit: "g")
    sauce = create_ingredient("Salsa de la abuela")
    # A migrated addition may share a listed name; the listed one wins.
    shadow = create_ingredient("Shadow")
    shadow.update_columns(name_es: "Huevo", name_en: "Huevo", normalized_name_es: "huevo", normalized_name_en: "huevo")
    theirs = create_ingredient("Potato", household: create_household(name: "Other household"))

    assert_difference "Ingredient.count", 2 do
      post "/api/meals", params: { servings: 1, meal_types: ["breakfast"], name: "Breakfast plate",
        ingredients: [
          { ingredient_id: egg.id, quantity: 2, unit: "piece" },
          { name: " HUEVO ", quantity: 1, unit: "piece" },
          { name: "egg", quantity: 1, unit: "piece", note: "beaten" },
          { name: "atun en lata", quantity: "½", unit: "package" },
          { name: "salsa de la abuela", quantity: 1, unit: "cup" },
          { name: "Potato", quantity: "1 1/2", unit: "KG", note: " peeled ", shopping_category: "produce" },
          { name: "potato", quantity: 1, unit: "piece" },
          { name: "Atún", quantity: 1, unit: "g" }
        ] }, as: :json
    end
    assert_response :created
    rows = response.parsed_body.dig("data", "ingredients")
    potato = household.ingredients.find_by!(normalized_name_es: "potato")
    synonym = household.ingredients.find_by!(normalized_name_es: "atun")
    assert_not_equal theirs.id, potato.id
    assert_equal [egg.id, egg.id, egg.id, tuna.id, sauce.id, potato.id, potato.id, synonym.id], rows.pluck("ingredient_id")
    assert_equal ["0.5", "package", "can", "Atún en lata", "Canned tuna"],
      rows[3].values_at("quantity", "unit", "package_name", "name_es", "name_en")
    assert_equal ["1.5", "kg", nil, "peeled", "Potato", "Potato"],
      rows[5].values_at("quantity", "unit", "package_name", "note", "name_es", "name_en")
    assert_equal (0..7).to_a, rows.pluck("position")
    assert_equal "produce", potato.shopping_category
    assert_equal 1, HouseholdIngredient.count
  end

  test "a name that is one listed food's Spanish name and another's English name selects the Spanish one" do
    create_listed_ingredient("Pie", name_es: "Tarta")
    foot = create_listed_ingredient("Foot", name_es: "Pie")

    post "/api/meals", params: { servings: 1, meal_types: ["dinner"], name: "Dinner",
      ingredients: [{ name: "pie", quantity: 1, unit: "piece" }] }, as: :json
    assert_response :created
    assert_equal foot.id, response.parsed_body.dig("data", "ingredients", 0, "ingredient_id")
  end

  test "package rows need the household's own package answer" do
    tuna = create_listed_ingredient("Tuna")
    create_buying(tuna, household: create_household(name: "Other household"), buy_by: "package", package_name: "can",
      package_size: 140, package_size_unit: "g")
    assert_no_difference "Meal.count" do
      post "/api/meals", params: { servings: 1, meal_types: ["lunch"], name: "Salad",
        ingredients: [{ ingredient_id: tuna.id, quantity: 1, unit: "package" }] }, as: :json
    end
    assert_field_error("ingredients[0].unit", "package_size_unknown")
  end

  test "invalid rows return field errors and roll back the entire update" do
    egg = create_ingredient("Egg")
    meal = create_meal("Breakfast", :breakfast, preferred_days: %i[monday])
    original = add_recipe_row(meal, egg, 2, :piece)
    # Each invalid row is the third, so its errors are keyed `ingredients[2]`.
    invalid_rows = {
      { ingredient_id: SecureRandom.uuid_v7, quantity: 1, unit: "g" } => ["ingredients[2].ingredient_id", "not_found"],
      { ingredient_id: egg.id, name: "Egg", quantity: 1, unit: "g" } => ["ingredients[2]", "ingredient_id_or_name"],
      { name: " ", quantity: 1, unit: "g" } => ["ingredients[2]", "ingredient_id_or_name"],
      { ingredient_id: egg.id, quantity: 0, unit: "g" } => ["ingredients[2].quantity", "invalid"],
      { ingredient_id: egg.id, quantity: "1/1001", unit: "g" } => ["ingredients[2].quantity", "invalid"],
      { ingredient_id: egg.id, quantity: 1, unit: "can" } => ["ingredients[2].unit", "inclusion"],
      { ingredient_id: egg.id, quantity: 1, unit: "package" } => ["ingredients[2].unit", "package_size_unknown"],
      { name: "New package", quantity: 1, unit: "package" } => ["ingredients[2].unit", "package_size_unknown"],
      { ingredient_id: egg.id, quantity: 1, unit: "g", note: 5 } => ["ingredients[2].note", "invalid"],
      { name: "Shrimp", quantity: 1, unit: "g", shopping_category: "seafood" } => ["ingredients[2].shopping_category", "inclusion"]
    }
    invalid_rows.each do |row, (key, code)|
      assert_no_difference ["Ingredient.count", "MealIngredient.count"] do
        put "/api/meals/#{meal.id}", params: { name: "Changed", preferred_days: ["friday"], meal_types: ["dinner"],
          ingredients: [{ name: "New draft", quantity: 1, unit: "g" }, { ingredient_id: egg.id, quantity: 1, unit: "g" }, row] },
          as: :json
      end
      assert_field_error(key, code, row.inspect)
      assert_equal ["Breakfast", %w[monday], ["breakfast"]], [meal.reload.name, meal.preferred_days, meal.meal_types]
      assert_equal [original.id], meal.meal_ingredients.pluck(:id)
    end
  end

  test "failed creation leaves neither a meal nor draft ingredients" do
    assert_no_difference ["Meal.count", "Ingredient.count"] do
      post "/api/meals", params: { servings: 1, meal_types: ["breakfast"], name: "Breakfast",
        ingredients: [{ name: "New draft", quantity: 1, unit: "g" }, { name: "Invalid", quantity: -1, unit: "g" }] },
        as: :json
    end
    assert_response :unprocessable_content
  end

  test "an empty ingredient array clears the recipe and non-arrays are rejected" do
    meal = create_meal("Breakfast", :breakfast)
    add_recipe_row(meal, "Egg", 2, :piece)
    [nil, "Egg", { name: "Egg" }, ["Egg"]].each do |ingredients|
      put "/api/meals/#{meal.id}", params: { ingredients: ingredients }, as: :json
      assert_field_error("ingredients", "invalid", ingredients.inspect)
    end
    put "/api/meals/#{meal.id}", params: { name: "Breakfast", servings: 1, meal_types: ["breakfast"], ingredients: [] }, as: :json
    assert_response :ok
    assert_empty meal.reload.meal_ingredients
  end
end
