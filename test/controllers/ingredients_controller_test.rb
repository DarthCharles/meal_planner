require "test_helper"

class IngredientsControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests

  EMPTY_BUYING = { "buy_by" => nil, "package_name" => nil, "package_size" => nil, "package_size_unit" => nil,
    "brand" => nil, "grams_per_cup" => nil, "grams_per_piece" => nil, "omit_from_shopping_list" => false }.freeze
  PACKAGE = { buy_by: "package", package_name: "jar", package_size: "390", package_size_unit: "g" }.freeze

  setup do
    @other = create_household(name: "Other household")
  end

  test "lists the listed ingredients and the household's additions by English name, each with the household's answer" do
    mayonnaise = create_listed_ingredient("Mayonnaise", name_es: "Mayonesa", synonyms_es: ["Mayo"], synonyms_en: ["Mayo"],
      shopping_category: "pantry", grams_per_cup: 220, kcal_per_100g: 680)
    create_buying(mayonnaise, **PACKAGE, brand: "McCormick")
    sauce = create_ingredient("Éclair sauce")
    create_listed_ingredient("Zucchini", name_es: "Calabacita")
    create_ingredient("Apple butter", household: @other)
    salad = create_meal("Tuna salad", :lunch)
    add_recipe_row(salad, mayonnaise, 1, :tablespoon)

    get "/api/ingredients", as: :json
    assert_response :ok
    data = response.parsed_body.fetch("data")
    assert_equal ["Éclair sauce", "Mayonnaise", "Zucchini"], data.pluck("name_en")
    assert_equal({ "id" => sauce.id, "listed" => false, "name_es" => "Éclair sauce", "name_en" => "Éclair sauce",
      "synonyms_es" => [], "synonyms_en" => [], "shopping_category" => "uncategorized", "grams_per_cup" => nil,
      "grams_per_piece" => nil, "buying" => EMPTY_BUYING, "recipe_units" => [], "meals" => [] }, data[0])
    assert_equal({ "id" => mayonnaise.id, "listed" => true, "name_es" => "Mayonesa", "name_en" => "Mayonnaise",
      "synonyms_es" => ["Mayo"], "synonyms_en" => ["Mayo"], "shopping_category" => "pantry", "grams_per_cup" => "220",
      "grams_per_piece" => nil,
      "buying" => EMPTY_BUYING.merge(PACKAGE.stringify_keys, "brand" => "McCormick"),
      "recipe_units" => ["tablespoon"], "meals" => [{ "id" => salad.id, "name" => "Tuna salad" }] }, data[1])
  end

  test "lists each unit once and the meals by name, archived meals included" do
    onion = create_listed_ingredient("Onion")
    stew = create_meal("Stew", :dinner)
    add_recipe_row(stew, onion, 2, :piece)
    add_recipe_row(stew, onion, 1, :cup)
    soup = create_meal("Soup", :lunch)
    add_recipe_row(soup, onion, 1, :cup)
    stew.archive!

    get "/api/ingredients", as: :json
    assert_equal [%w[cup piece], [{ "id" => soup.id, "name" => "Soup" }, { "id" => stew.id, "name" => "Stew" }]],
      response.parsed_body.dig("data", 0).values_at("recipe_units", "meals")
  end

  test "households that use one listed ingredient never see each other's meals, units, or answers" do
    rice = create_listed_ingredient("Rice")
    theirs = create_buying(rice, household: @other, **PACKAGE, brand: "Theirs")
    add_recipe_row(create_meal("Their paella", :lunch, household: @other), rice, 1, :package)
    mine = create_meal("My rice", :dinner)
    add_recipe_row(mine, rice, 200)

    get "/api/ingredients", as: :json
    assert_equal [EMPTY_BUYING, ["g"], [{ "id" => mine.id, "name" => "My rice" }]],
      response.parsed_body.dig("data", 0).values_at("buying", "recipe_units", "meals")

    put "/api/ingredients/#{rice.id}/buying", params: { buy_by: "weight" }, as: :json
    assert_response :ok
    assert_equal [EMPTY_BUYING.merge("buy_by" => "weight"), ["g"], [{ "id" => mine.id, "name" => "My rice" }]],
      response.parsed_body.fetch("data").values_at("buying", "recipe_units", "meals")
    assert_equal ["package", "Theirs"], [theirs.reload.buy_by, theirs.brand]
  end

  test "another household's addition is unknown on every route and in a recipe row" do
    theirs = create_ingredient("Secret sauce", household: @other)

    get "/api/ingredients", as: :json
    assert_empty response.parsed_body.fetch("data")
    patch "/api/ingredients/#{theirs.id}", params: { name: "Mine" }, as: :json
    assert_error(:not_found, "ingredient_not_found")
    delete "/api/ingredients/#{theirs.id}", as: :json
    assert_error(:not_found, "ingredient_not_found")
    put "/api/ingredients/#{theirs.id}/buying", params: { buy_by: "piece" }, as: :json
    assert_error(:not_found, "ingredient_not_found")
    assert_no_difference "Meal.count" do
      post "/api/meals", params: { name: "Soup", servings: 1, meal_types: ["lunch"],
        ingredients: [{ ingredient_id: theirs.id, quantity: 1, unit: "g" }] }, as: :json
    end
    assert_field_error("ingredients[0].ingredient_id", "not_found")
    assert_equal "Secret sauce", theirs.reload.name
    assert_not HouseholdIngredient.exists?
  end

  test "listed ingredients cannot be changed or deleted, and unknown ids are not found" do
    listed = create_listed_ingredient("Rice")
    [listed.id, SecureRandom.uuid_v7, "-1"].each do |id|
      patch "/api/ingredients/#{id}", params: { name: "Changed" }, as: :json
      assert_error(:not_found, "ingredient_not_found", id)
      delete "/api/ingredients/#{id}", as: :json
      assert_equal({ "error" => { "code" => "ingredient_not_found" } }, response.parsed_body)
    end
    [SecureRandom.uuid_v7, "-1"].each do |id|
      put "/api/ingredients/#{id}/buying", params: { buy_by: "piece" }, as: :json
      assert_error(:not_found, "ingredient_not_found", id)
    end
    assert_equal "Rice", listed.reload.name_en
  end

  test "adds an ingredient with a cleaned name and leaves how it is bought unanswered" do
    assert_difference "household.ingredients.count", 1 do
      post "/api/ingredients", params: { name: "  Salsa de   la abuela ", shopping_category: "pantry", buy_by: "piece" }, as: :json
    end
    assert_response :created
    data = response.parsed_body.fetch("data")
    assert_equal ["Salsa de la abuela", "Salsa de la abuela", false, "pantry", EMPTY_BUYING],
      data.values_at("name_es", "name_en", "listed", "shopping_category", "buying")

    post "/api/ingredients", params: { name: "Other sauce" }, as: :json
    assert_equal "uncategorized", response.parsed_body.dig("data", "shopping_category")
  end

  test "rejects names and sections on create and update and writes nothing" do
    listed = create_listed_ingredient("Onion", name_es: "Cebolla")
    addition = create_ingredient("Catalog egg")
    other = create_ingredient("Catalog milk")
    create_ingredient("Their sauce", household: @other)
    { "" => { "code" => "blank" }, "\u0301" => { "code" => "blank" }, "a" * 121 => { "code" => "too_long" },
      "a\u0000b" => { "code" => "invalid" }, " ONION " => { "code" => "taken", "ingredient_id" => listed.id },
      "cebolla" => { "code" => "taken", "ingredient_id" => listed.id },
      "CATÁLOG EGG" => { "code" => "taken", "ingredient_id" => addition.id } }.each do |name, expected|
      assert_no_difference "Ingredient.count", name do
        post "/api/ingredients", params: { name: name }, as: :json
      end
      assert_equal expected["code"], assert_error(:unprocessable_content, "validation_failed", name).dig("fields", "name", 0, "code")
      assert_equal expected["ingredient_id"], response.parsed_body.dig("error", "fields", "name", 0, "ingredient_id") if expected["ingredient_id"]

      patch "/api/ingredients/#{other.id}", params: { name: name, shopping_category: "frozen" }, as: :json
      assert_field_error("name", expected["code"], name)
      assert_equal ["Catalog milk", "uncategorized"], [other.reload.name, other.shopping_category]
    end

    ["seafood", "", nil].each do |category|
      post "/api/ingredients", params: { name: "New", shopping_category: category }, as: :json
      assert_field_error("shopping_category", "inclusion", category.inspect)
      patch "/api/ingredients/#{other.id}", params: { name: "Unsaved", shopping_category: category }, as: :json
      assert_field_error("shopping_category", "inclusion", category.inspect)
      assert_equal "Catalog milk", other.reload.name
    end

    post "/api/ingredients", params: { name: "Their sauce" }, as: :json
    assert_response :created
  end

  test "rejects a name or section that is not text, on create and update, with every other field error" do
    addition = create_ingredient("Sauce", shopping_category: "pantry")
    cases = []
    [true, 5, ["Sauce"], { "es" => "Sauce" }, [], {}].each do |value|
      cases << [{ name: value }, { "name" => "invalid" }]
      cases << [{ name: "New", shopping_category: value }, { "shopping_category" => "inclusion" }]
      cases << [{ name: value, shopping_category: value }, { "name" => "invalid", "shopping_category" => "inclusion" }]
    end
    cases << [{ name: true, shopping_category: "seafood" }, { "name" => "invalid", "shopping_category" => "inclusion" }]
    cases << [{ name: "", shopping_category: ["meat"] }, { "name" => "blank", "shopping_category" => "inclusion" }]
    cases << [{ name: nil, shopping_category: nil }, { "name" => "blank", "shopping_category" => "inclusion" }]

    cases.each do |body, expected|
      [[:post, "/api/ingredients"], [:patch, "/api/ingredients/#{addition.id}"]].each do |verb, path|
        assert_no_difference "Ingredient.count", body.inspect do
          public_send(verb, path, params: body, as: :json)
        end
        fields = assert_error(:unprocessable_content, "validation_failed", body.inspect).fetch("fields")
        assert_equal expected, fields.transform_values { |errors| errors.sole.fetch("code") }, "#{verb} #{body.inspect}"
      end
      assert_equal ["Sauce", "pantry"], [addition.reload.name, addition.shopping_category]
    end
  end

  test "a patch keeps omitted fields and checks the name only when it changes" do
    listed = create_listed_ingredient("Rice")
    addition = create_ingredient("Temporary", shopping_category: "pantry")
    addition.update_columns(name_es: "Rice", name_en: "Rice", normalized_name_es: "rice", normalized_name_en: "rice")

    patch "/api/ingredients/#{addition.id}", params: { shopping_category: "frozen" }, as: :json
    assert_response :ok
    assert_equal ["Rice", "frozen"], response.parsed_body.fetch("data").values_at("name_en", "shopping_category")
    patch "/api/ingredients/#{addition.id}", params: { name: "Brown rice" }, as: :json
    assert_equal ["Brown rice", "Brown rice", "frozen"],
      response.parsed_body.fetch("data").values_at("name_es", "name_en", "shopping_category")
    patch "/api/ingredients/#{addition.id}", params: { name: listed.name_en }, as: :json
    assert_field_error("name", "taken")
  end

  test "a new name or section, and a deletion, reach the saved lists that hold the ingredient" do
    addition = create_ingredient("Sauce", shopping_category: "pantry")
    holding = create_menu(Date.new(2026, 11, 16)).create_shopping_list!(people_count: 1)
    holding.items.create!(ingredient: addition, quantity: 1, unit: "g")
    apart = create_menu(Date.new(2026, 11, 23)).create_shopping_list!(people_count: 1)
    versions = -> { [holding.reload.version, apart.reload.version] }
    start = holding.version

    patch "/api/ingredients/#{addition.id}", params: { name: "Sauce", shopping_category: "pantry" }, as: :json
    assert_equal [start, apart.version], versions.call
    patch "/api/ingredients/#{addition.id}", params: { name: "Green sauce" }, as: :json
    patch "/api/ingredients/#{addition.id}", params: { shopping_category: "frozen" }, as: :json
    assert_equal [start + 2, apart.version], versions.call

    create_buying(addition, buy_by: "piece")
    delete "/api/ingredients/#{addition.id}", as: :json
    assert_response :no_content
    assert_empty response.body
    assert_equal [start + 3, apart.version], versions.call
    assert_empty holding.items.reload
    assert_not HouseholdIngredient.exists?
  end

  test "refuses to delete an ingredient that any meal uses, including archived ones" do
    used = create_ingredient("Used onion")
    meal = create_meal("Onion soup", :lunch)
    row = add_recipe_row(meal, used, 100)
    meal.archive!
    assert_no_difference ["Ingredient.count", "MealIngredient.count"] do
      delete "/api/ingredients/#{used.id}", as: :json
    end
    assert_equal({ "code" => "ingredient_in_use", "details" => { "meal_ids" => [meal.id] } }, assert_error(:conflict, "ingredient_in_use"))
    assert_equal used.id, row.reload.ingredient_id
  end

  test "a put is the whole answer, for listed ingredients and additions" do
    [create_listed_ingredient("Rice"), create_ingredient("Sauce")].each do |ingredient|
      full = { buy_by: "package", package_name: "bag", package_size: "1", package_size_unit: "kg", brand: "  Verde Valle ",
        grams_per_cup: "200.5", grams_per_piece: 3, omit_from_shopping_list: true }
      put "/api/ingredients/#{ingredient.id}/buying", params: full, as: :json
      assert_response :ok
      assert_equal full.stringify_keys.merge("brand" => "Verde Valle", "grams_per_piece" => "3"),
        response.parsed_body.dig("data", "buying")

      put "/api/ingredients/#{ingredient.id}/buying",
        params: { buy_by: "weight", package_name: "bag", package_size: "1", package_size_unit: "kg", brand: " " }, as: :json
      assert_equal EMPTY_BUYING.merge("buy_by" => "weight"), response.parsed_body.dig("data", "buying")

      put "/api/ingredients/#{ingredient.id}/buying", params: { package_name: 5, package_size: "x" }, as: :json
      assert_equal EMPTY_BUYING, response.parsed_body.dig("data", "buying")
    end
    assert_equal 2, household.household_ingredients.count
  end

  test "rejects each invalid answer field and writes nothing" do
    saved = create_listed_ingredient("Milk")
    answer = create_buying(saved, buy_by: "piece", brand: "Kept")
    unanswered = create_listed_ingredient("Rice")
    cases = [
      [{ buy_by: "volume" }, "buy_by", "inclusion"], [{ buy_by: "" }, "buy_by", "inclusion"],
      [{ buy_by: ["piece"] }, "buy_by", "inclusion"], [{ buy_by: 1 }, "buy_by", "inclusion"],
      [PACKAGE.except(:package_name), "package_name", "blank"], [PACKAGE.except(:package_size), "package_size", "blank"],
      [PACKAGE.except(:package_size_unit), "package_size_unit", "blank"],
      [PACKAGE.merge(package_name: "crate"), "package_name", "inclusion"],
      [PACKAGE.merge(package_name: ["jar"]), "package_name", "inclusion"],
      [PACKAGE.merge(package_size_unit: "cup"), "package_size_unit", "inclusion"],
      [PACKAGE.merge(package_size_unit: 5), "package_size_unit", "inclusion"],
      [{ brand: 5 }, "brand", "invalid"], [{ brand: ["a"] }, "brand", "invalid"], [{ brand: { name: "a" } }, "brand", "invalid"],
      [{ brand: "a" * 121 }, "brand", "too_long"]
    ]
    [:package_size, :grams_per_cup, :grams_per_piece].each do |field|
      [false, [], {}, { "g" => 1 }, "NaN", "Infinity"].each { |value| cases << [PACKAGE.merge(field => value), field.to_s, "not_a_number"] }
      { "lots" => "not_a_number", true => "not_a_number", [1] => "not_a_number", 0 => "greater_than",
        "0.0000001" => "greater_than", 1_000_001 => "less_than_or_equal_to" }.each do |value, code|
        cases << [PACKAGE.merge(field => value), field.to_s, code]
      end
    end
    ["", "  "].each do |blank|
      cases << [PACKAGE.merge(package_size: blank), "package_size", "blank"]
      cases << [{ grams_per_cup: blank }, "grams_per_cup", "not_a_number"]
      cases << [{ grams_per_piece: blank }, "grams_per_piece", "not_a_number"]
    end
    [nil, "false", 0].each { |value| cases << [{ omit_from_shopping_list: value }, "omit_from_shopping_list", "inclusion"] }

    cases.each do |body, field, code|
      [saved, unanswered].each do |ingredient|
        put "/api/ingredients/#{ingredient.id}/buying", params: body, as: :json
        assert_field_error(field, code, body.inspect)
        assert_equal [field], response.parsed_body.dig("error", "fields").keys, body.inspect
      end
      assert_equal ["piece", "Kept", 1], [answer.reload.buy_by, answer.brand, HouseholdIngredient.count], body.inspect
    end
  end

  test "an answer leaves packages only when no recipe, archived or not, measures in them" do
    can = create_listed_ingredient("Tuna")
    answer = create_buying(can, **PACKAGE)
    meal = create_meal("Salad", :lunch)
    add_recipe_row(meal, can, 2, :package)
    meal.archive!

    [{ buy_by: "weight" }, { buy_by: nil }, {}].each do |body|
      put "/api/ingredients/#{can.id}/buying", params: body, as: :json
      assert_equal({ "meal_ids" => [meal.id] }, assert_error(:conflict, "used_in_packages", body.inspect).fetch("details"))
      assert_equal "package", answer.reload.buy_by
    end
    put "/api/ingredients/#{can.id}/buying", params: { buy_by: "weight", brand: 5 }, as: :json
    assert_field_error("brand", "invalid")

    put "/api/ingredients/#{can.id}/buying", params: PACKAGE.merge(omit_from_shopping_list: true), as: :json
    assert_response :ok
    assert_equal [true, "package"], response.parsed_body.dig("data", "buying").values_at("omit_from_shopping_list", "buy_by")
  end

  test "the list runs the same queries for one ingredient as for many" do
    rice = create_listed_ingredient("Rice")
    create_buying(rice, buy_by: "weight")
    add_recipe_row(create_meal("Soup", :lunch), rice, 100)
    get "/api/me"
    assert_response :ok
    one = count_selects { get "/api/ingredients", as: :json }

    meal = create_meal("Stew", :dinner)
    4.times do |index|
      ingredient = create_ingredient("Onion #{index}")
      create_buying(ingredient, buy_by: "piece")
      add_recipe_row(meal, ingredient, 1)
      add_recipe_row(create_meal("Extra #{index}", :lunch), rice, 1)
    end
    create_listed_ingredient("Unused")
    assert_equal one, count_selects { get "/api/ingredients", as: :json }
    assert_equal 6, response.parsed_body.fetch("data").size
  end
end
