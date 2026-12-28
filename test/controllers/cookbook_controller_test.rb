require "test_helper"

# Exercises the cookbook contract through authenticated Rails requests.
class CookbookControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  include CookbookIngredients

  FIRST = "huevos_rancheros"
  SECOND = "huevos_mexicana"

  test "lists the bilingual catalog in file order with shared food IDs and a fixed query count" do
    load_cookbook_ingredients
    assert_equal 4, count_selects { get "/api/cookbook" }
    assert_response :ok
    recipes = response.parsed_body.fetch("data")
    assert_equal Cookbook::BY_CODE.keys, recipes.pluck("code")
    assert recipes.all? { |recipe| recipe.key?("meal_id") && recipe["meal_id"].nil? }

    first, second = recipes
    assert_equal ["Huevos rancheros", "Ranch-style eggs", 2, ["breakfast"]],
      first.values_at("name_es", "name_en", "servings", "meal_types")
    assert_equal Ingredient.listed.find_by!(code: "egg").id, first.fetch("ingredients").first.fetch("ingredient_id")
    assert_equal ["Cebolla", "Onion", "0.25", "piece", nil, nil],
      first.fetch("ingredients")[3].values_at("name_es", "name_en", "quantity", "unit", "note_es", "note_en")
    assert_equal ["picado", "diced"], second.fetch("ingredients")[1].values_at("note_es", "note_en")
  end

  test "copies unique selections in file order and returns skipped selections in file order on retry" do
    load_cookbook_ingredients(Cookbook::RECIPES.first(2))
    ids = nil
    assert_difference -> { household.meals.count }, 2 do
      assert_no_difference -> { Ingredient.count } do
        result = copy([SECOND, FIRST, SECOND], "en")
        assert_empty result.fetch("skipped")
        created = result.fetch("created")
        assert_equal ["Ranch-style eggs", "Mexican-style scrambled eggs"], created.pluck("name")
        row = created.last.fetch("ingredients")[1]
        assert_equal ["diced", "1", 1], row.values_at("note", "quantity", "position")
        assert_empty created.last.fetch("preferred_days")
        assert_nil created.last.fetch("recipe_url")
        refute created.last.key?("cookbook_code")
        ids = created.pluck("id")
      end
    end
    result = copy([SECOND, FIRST], "es")
    assert_empty result.fetch("created")
    assert_equal [[FIRST, ids.first], [SECOND, ids.last]], result.fetch("skipped").map { |row| row.values_at("code", "meal_id") }
  end

  test "skips an active normalized name without treating that meal as a copy or blocking a different locale" do
    load_cookbook_ingredients
    original = create_meal("  HUEVOS   RÁNCHEROS ", :breakfast)
    result = copy([FIRST, SECOND], "es")
    assert_equal [{ "code" => FIRST, "meal_id" => original.id }], result.fetch("skipped")
    spanish = result.fetch("created").sole
    assert_equal "Huevos a la mexicana", spanish.fetch("name")
    assert_equal "picado", spanish.fetch("ingredients")[1].fetch("note")
    assert_nil cookbook_meal_id(FIRST)
    assert_equal spanish.fetch("id"), cookbook_meal_id(SECOND)
    assert_equal "Ranch-style eggs", copy([FIRST], "en").fetch("created").sole.fetch("name")
  end

  test "retains provenance through PUT, prefers an active copy over a name match, and replaces an archived copy" do
    load_cookbook_ingredients
    original = copy([FIRST], "en").fetch("created").sole.fetch("id")
    put "/api/meals/#{original}", params: { name: "Saturday eggs", servings: 2, meal_types: ["breakfast"],
      cookbook_code: SECOND }, as: :json
    assert_response :ok
    assert_equal FIRST, Meal.find(original).cookbook_code
    assert_equal original, cookbook_meal_id(FIRST)
    collision = create_meal("Huevos rancheros", :breakfast)
    assert_equal original, copy([FIRST], "es").fetch("skipped").sole.fetch("meal_id")

    delete "/api/meals/#{original}"
    assert_response :no_content
    assert_nil cookbook_meal_id(FIRST)
    replacement = copy([FIRST], "en").fetch("created").sole
    refute_equal original, replacement.fetch("id")
    assert_equal replacement.fetch("id"), cookbook_meal_id(FIRST)
    assert Meal.find(original).archived?
    assert_nil collision.reload.cookbook_code
  end

  test "households see only their own copy and scale it to their own setting" do
    load_cookbook_ingredients
    other = create_household(name: "Other kitchen", people_count: 3)
    member = create_authenticated_member(household: other, subject: "social|other")
    other_headers = session_headers(member.user)
    other_meal = copy([FIRST], "es", headers: other_headers).fetch("created").sole
    other_id = other_meal.fetch("id")
    assert_equal [3, "6"], [other_meal.fetch("servings"), other_meal.fetch("ingredients").first.fetch("quantity")]
    assert_nil cookbook_meal_id(FIRST)
    meal = copy([FIRST], "es").fetch("created").sole
    id = meal.fetch("id")
    assert_equal [2, "4"], [meal.fetch("servings"), meal.fetch("ingredients").first.fetch("quantity")]
    assert_equal [id, 2], cookbook_recipe(FIRST).values_at("meal_id", "servings")
    assert_equal [other_id, 3], cookbook_recipe(FIRST, headers: other_headers).values_at("meal_id", "servings")
  end

  test "preview and copy agree on servings and every amount for one through four people" do
    load_cookbook_ingredients
    (1..4).each do |count|
      household.setting.update!(default_people_count: count)
      recipe = cookbook_recipe(FIRST)
      created = copy([FIRST], "es").fetch("created").sole
      assert_equal count, recipe.fetch("servings")
      assert_equal count, created.fetch("servings")
      assert_equal recipe.fetch("ingredients").map { |row| row.values_at("ingredient_id", "quantity", "unit") },
        created.fetch("ingredients").map { |row| row.values_at("ingredient_id", "quantity", "unit") }
      delete "/api/meals/#{created.fetch("id")}"
      assert_response :no_content
    end
  end

  test "changing the setting scales previews while saved copies and handwritten recipes keep their amounts" do
    load_cookbook_ingredients
    copy_meal = copy([FIRST], "es").fetch("created").sole
    handwritten = create_meal("Weekend breakfast", :breakfast, servings: 1)
    add_recipe_row(handwritten, Ingredient.listed.find_by!(code: "egg"), 1, :piece)

    patch "/api/settings", params: { default_people_count: 3 }, as: :json
    assert_response :ok
    preview = cookbook_recipe(FIRST)
    assert_equal [copy_meal.fetch("id"), 3], preview.values_at("meal_id", "servings")
    assert_equal "6", preview.fetch("ingredients").first.fetch("quantity")

    get "/api/meals/#{copy_meal.fetch("id")}"
    assert_response :ok
    assert_equal copy_meal, response.parsed_body.fetch("data")
    get "/api/meals/#{handwritten.id}"
    assert_response :ok
    saved = response.parsed_body.fetch("data")
    assert_equal [1, "1"], [saved.fetch("servings"), saved.fetch("ingredients").sole.fetch("quantity")]
  end

  test "rejects every invalid field in one response without saving any valid selection" do
    cases = [
      [{}, { "codes" => "blank", "locale" => "blank" }],
      [{ codes: [] }, { "codes" => "blank", "locale" => "blank" }],
      [{ codes: FIRST, locale: "fr" }, { "codes" => "invalid", "locale" => "inclusion" }],
      [{ codes: nil, locale: "en" }, { "codes" => "invalid" }],
      [{ codes: [FIRST, "unknown", 1, nil, { code: SECOND }], locale: false },
        { "codes[1]" => "inclusion", "codes[2]" => "invalid", "codes[3]" => "invalid",
          "codes[4]" => "invalid", "locale" => "inclusion" }]
    ]
    assert_no_difference [-> { household.meals.count }, -> { Ingredient.count }] do
      cases.each do |request, expected|
        post "/api/cookbook/copies", params: request, as: :json
        error = assert_error(:unprocessable_content, "validation_failed")
        assert_equal expected, error.fetch("fields").transform_values { |values| values.sole.fetch("code") }
      end
    end
  end

  test "rejects a null character before validating cookbook selections" do
    post "/api/cookbook/copies", params: { codes: [FIRST, "bad\0"], locale: "fr" }, as: :json
    error = assert_error(:unprocessable_content, "validation_failed")
    assert_equal({ "codes[1]" => [{ "code" => "invalid" }] }, error.fetch("fields"))
  end

  test "requires a session to list and copy and checks the origin on a copy" do
    get "/api/cookbook", headers: { "Cookie" => nil }
    assert_error :unauthorized, "unauthenticated"
    post "/api/cookbook/copies", headers: { "Cookie" => nil }
    assert_error :unauthorized, "unauthenticated"
    post "/api/cookbook/copies", headers: { "Origin" => "https://other.example.test" }
    assert_error :forbidden, "invalid_origin"
  end

  private

  def copy(codes, locale, headers: {})
    post "/api/cookbook/copies", params: { codes: codes, locale: locale }, as: :json, headers: headers
    assert_response :created
    response.parsed_body.fetch("data")
  end

  def cookbook_meal_id(code, headers: {})
    cookbook_recipe(code, headers: headers).fetch("meal_id")
  end

  def cookbook_recipe(code, headers: {})
    get "/api/cookbook", headers: headers
    assert_response :ok
    response.parsed_body.fetch("data").find { |recipe| recipe.fetch("code") == code }
  end
end
