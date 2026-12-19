require "test_helper"

class IngredientsControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  test "creates an ingredient with a cleaned name and its buying fields" do
    assert_difference "Ingredient.count", 1 do
      post "/ingredients", params: { name: "  Crème   fraîche ", shopping_category: "pantry", buy_by: "package",
        package_name: "can", package_size: "140", package_size_unit: "g" }, as: :json
    end
    assert_response :created
    ingredient = Ingredient.find_by!(normalized_name: "creme fraiche")
    assert_equal({ "id" => ingredient.id, "name" => "Crème fraîche", "shopping_category" => "pantry", "buy_by" => "package",
      "package_name" => "can", "package_size" => "140", "package_size_unit" => "g", "grams_per_piece" => nil,
      "grams_per_ml" => nil, "omit_from_shopping_list" => false, "meals" => [] }, response.parsed_body["data"])
  end

  test "rejects blank and duplicate names on create and update, naming the ingredient that holds the name" do
    egg = create_ingredient("Catalog egg")
    other = create_ingredient("Catalog onion")
    { "" => [{ "code" => "blank" }], "  " => [{ "code" => "blank" }],
      " CATÁLOG EGG " => [{ "code" => "taken", "ingredient_id" => egg.id }] }.each do |name, expected|
      assert_no_difference "Ingredient.count" do
        post "/ingredients", params: { name: name, buy_by: "piece" }, as: :json
      end
      assert_equal expected, assert_error(:unprocessable_content, "validation_failed").dig("fields", "name")

      patch "/ingredients/#{other.id}", params: { name: name }, as: :json
      assert_equal expected, assert_error(:unprocessable_content, "validation_failed").dig("fields", "name")
      assert_equal "Catalog onion", other.reload.name
    end
  end

  test "rejects names the database cannot store" do
    { "a" * 121 => "too_long", "\u0301" => "blank", "a\u0000b" => "invalid" }.each do |name, code|
      assert_no_difference "Ingredient.count" do
        post "/ingredients", params: { name: name, buy_by: "piece" }, as: :json
      end
      assert_field_error "name", code, name.inspect
    end
  end

  test "updates buying fields and rejects invalid ones atomically" do
    ingredient = create_ingredient("Milk", buy_by: "volume")
    patch "/ingredients/#{ingredient.id}", params: { grams_per_ml: "1.03", omit_from_shopping_list: true }, as: :json
    assert_response :ok
    assert_equal ["1.03", true], response.parsed_body.fetch("data").values_at("grams_per_ml", "omit_from_shopping_list")

    { { buy_by: "litre" } => ["buy_by", "inclusion"], { buy_by: "package" } => ["package_name", "blank"],
      { package_size: 1 } => ["package_size_unit", "blank"], { grams_per_piece: 0 } => ["grams_per_piece", "greater_than"],
      { shopping_category: nil } => ["shopping_category", "inclusion"],
      { omit_from_shopping_list: "maybe" } => ["omit_from_shopping_list", "inclusion"],
      { omit_from_shopping_list: "false" } => ["omit_from_shopping_list", "inclusion"],
      { omit_from_shopping_list: nil } => ["omit_from_shopping_list", "inclusion"] }.each do |invalid, (key, code)|
      patch "/ingredients/#{ingredient.id}", params: { name: "Unsaved", **invalid }, as: :json
      assert_field_error(key, code, invalid.inspect)
      assert_equal ["Milk", "volume", BigDecimal("1.03"), true],
        [ingredient.reload.name, ingredient.buy_by, ingredient.grams_per_ml, ingredient.omit_from_shopping_list], invalid.inspect
    end
  end

  test "renames keep the id and the recipes that use it, and the catalog lists meals by name" do
    ingredient = create_ingredient("Catalog tomato")
    soup = create_meal("Soup", :lunch)
    pasta = create_meal("Pasta", :dinner)
    row = add_recipe_row(soup, ingredient, 150, note: "diced")
    add_recipe_row(pasta, ingredient, 100)

    patch "/ingredients/#{ingredient.id}", params: { name: "  Catalog cherry tomato  " }, as: :json
    assert_response :ok
    assert_equal [{ "id" => pasta.id, "name" => "Pasta" }, { "id" => soup.id, "name" => "Soup" }],
      response.parsed_body.dig("data", "meals")
    get "/meals/#{soup.id}"
    assert_equal [row.id, ingredient.id, "Catalog cherry tomato", "150", "diced"],
      response.parsed_body.dig("data", "ingredients", 0).values_at("id", "ingredient_id", "name", "quantity", "note")
  end

  test "lists the catalog by folded name" do
    %w[Zucchini Éclair Açaí Mango].each { |name| create_ingredient(name) }
    get "/ingredients"
    assert_equal %w[Açaí Éclair Mango Zucchini], response.parsed_body.fetch("data").pluck("name")
  end

  test "deletes unused ingredients and refuses ones used by any meal, including archived ones" do
    unused = create_ingredient("Unused onion")
    assert_difference "Ingredient.count", -1 do
      delete "/ingredients/#{unused.id}", as: :json
    end
    assert_response :no_content
    assert_empty response.body

    used = create_ingredient("Used onion")
    meal = create_meal("Onion soup", :lunch)
    row = add_recipe_row(meal, used, 100)
    meal.archive!
    assert_no_difference ["Ingredient.count", "MealIngredient.count"] do
      delete "/ingredients/#{used.id}", as: :json
    end
    assert_equal({ "code" => "ingredient_in_use", "details" => { "meal_ids" => [meal.id] } }, assert_error(:conflict, "ingredient_in_use"))
    assert_equal used.id, row.reload.ingredient_id
  end

  test "missing and malformed ids return ingredient_not_found" do
    ["-1", SecureRandom.uuid_v7].each do |id|
      get "/ingredients/#{id}", as: :json
      assert_error(:not_found, "ingredient_not_found")
      patch "/ingredients/#{id}", params: { name: "Missing" }, as: :json
      assert_error(:not_found, "ingredient_not_found")
      post "/ingredients/#{id}/merge", params: { into_id: create_ingredient("Target #{id}").id }, as: :json
      assert_error(:not_found, "ingredient_not_found")
      delete "/ingredients/#{id}", as: :json
      assert_equal({ "error" => { "code" => "ingredient_not_found" } }, response.parsed_body)
    end
  end

  test "category codes are validated" do
    ingredient = create_ingredient("Frozen broccoli", shopping_category: "frozen")
    ["seafood", "Congelados", ""].each do |invalid|
      patch "/ingredients/#{ingredient.id}", params: { name: "Unsaved name", shopping_category: invalid }, as: :json
      assert_field_error("shopping_category", "inclusion", invalid.inspect)
      assert_equal ["Frozen broccoli", "frozen"], [ingredient.reload.name, ingredient.shopping_category]
    end
  end

  test "the catalog runs the same queries for one ingredient as for many" do
    add_recipe_row(create_meal("Soup", :lunch), create_ingredient("Carrot"), 100)
    get "/me"
    assert_response :ok
    one = count_selects { get "/ingredients", as: :json }

    meal = create_meal("Stew", :dinner)
    4.times { |index| add_recipe_row(meal, create_ingredient("Onion #{index}"), 1) }
    create_ingredient("Unused")
    assert_equal one, count_selects { get "/ingredients", as: :json }
    assert_equal 6, response.parsed_body.fetch("data").size
  end

  test "shows one ingredient with its meals" do
    ingredient = create_ingredient("Lentils", shopping_category: "pantry")
    soup = create_meal("Soup", :lunch)
    add_recipe_row(soup, ingredient, 200)

    get "/ingredients/#{ingredient.id}", as: :json
    assert_response :ok
    data = response.parsed_body.fetch("data")
    assert_equal [ingredient.id, "Lentils", "pantry", [{ "id" => soup.id, "name" => "Soup" }]],
      data.values_at("id", "name", "shopping_category", "meals")
  end

  test "merges an ingredient into another and returns the target with warnings" do
    eggs = create_ingredient("Eggs")
    egg = create_ingredient("Egg", buy_by: "piece")
    omelette = create_meal("Omelette", :breakfast)
    row = add_recipe_row(omelette, eggs, 100)

    post "/ingredients/#{eggs.id}/merge", params: { into_id: egg.id }, as: :json
    assert_response :ok
    assert_equal [egg.id, [{ "id" => omelette.id, "name" => "Omelette" }]],
      response.parsed_body.fetch("data").values_at("id", "meals")
    assert_equal [{ "code" => "cannot_convert", "meal_id" => omelette.id, "row" => 0 }], response.parsed_body.fetch("warnings")
    assert_equal egg.id, row.reload.ingredient_id
    assert_not Ingredient.exists?(eggs.id)
  end

  test "a merge needs a different target" do
    ingredient = create_ingredient("Rice")
    [nil, "", 5].each do |invalid|
      post "/ingredients/#{ingredient.id}/merge", params: { into_id: invalid }, as: :json
      assert_field_error("into_id", "blank", invalid.inspect)
    end
    post "/ingredients/#{ingredient.id}/merge", params: { into_id: ingredient.id }, as: :json
    assert_error(:unprocessable_content, "same_ingredient")
    assert Ingredient.exists?(ingredient.id)
  end

  test "merging rows measured in packages needs a target with a package size" do
    can = create_ingredient("Tuna can", buy_by: "package", package_name: "can", package_size: 140, package_size_unit: "g")
    tuna = create_ingredient("Tuna")
    salad = create_meal("Salad", :lunch)
    row = add_recipe_row(salad, can, 2, :package)

    post "/ingredients/#{can.id}/merge", params: { into_id: tuna.id }, as: :json
    assert_equal({ "meal_ids" => [salad.id] }, assert_error(:unprocessable_content, "package_size_required").fetch("details"))
    assert_equal can.id, row.reload.ingredient_id
  end
end
