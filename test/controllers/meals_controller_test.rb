require "test_helper"

class MealsControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  test "meal list and detail return fields, canonical quantities, and rows in order" do
    meal = create_meal("Oatmeal", :breakfast, instructions: "Con leche")
    apple = add_recipe_row(meal, "Apple", 1, :piece)
    banana = add_recipe_row(meal, "Banana", "⅛", :cup, note: "sliced")
    expected = {
      "id" => meal.id, "name" => "Oatmeal", "instructions" => "Con leche", "servings" => 1, "recipe_url" => nil,
      "meal_types" => ["breakfast"], "preferred_days" => [], "archived_at" => nil,
      "ingredients" => [
        { "id" => apple.id, "ingredient_id" => apple.ingredient_id, "name_es" => "Apple", "name_en" => "Apple", "quantity" => "1",
          "unit" => "piece", "package_name" => nil, "note" => nil, "position" => 0 },
        { "id" => banana.id, "ingredient_id" => banana.ingredient_id, "name_es" => "Banana", "name_en" => "Banana", "quantity" => "0.125",
          "unit" => "cup", "package_name" => nil, "note" => "sliced", "position" => 1 }
      ]
    }

    get "/api/meals/#{meal.id}", as: :json
    assert_response :ok
    assert_equal({ "data" => expected }, response.parsed_body)

    get "/api/meals", as: :json
    assert_equal [expected], response.parsed_body.fetch("data")
  end

  test "a save sends the whole meal: every field error at once, omitted fields emptied, and warnings" do
    post "/api/meals", params: { ingredients: [{ name: "Carrot", quantity: 0, unit: "g" }] }, as: :json
    error = assert_error(:unprocessable_content, "validation_failed")
    assert_equal %w[name servings meal_types ingredients[0].quantity], error.fetch("fields").keys

    post "/api/meals", params: { name: "Soup", servings: 1, meal_types: [" LUNCH ", "lunch"], instructions: "Warm",
      preferred_days: ["monday"], ingredients: [{ name: "Carrot", quantity: "0.5", unit: "g" }] }, as: :json
    assert_response :created
    assert_equal [{ "code" => "unlikely_amount", "row" => 0 }], response.parsed_body.fetch("warnings")
    id = response.parsed_body.dig("data", "id")
    assert ApplicationRecord.uuid?(id)

    put "/api/meals/#{id}", params: { name: "Soup", servings: 2, meal_types: ["lunch"] }, as: :json
    assert_response :ok
    assert_equal [{ "code" => "no_ingredients" }], response.parsed_body.fetch("warnings")
    data = response.parsed_body.fetch("data")
    assert_equal [2, nil, ["lunch"], [], []],
      [data["servings"], data["instructions"], data["meal_types"], data["preferred_days"], data["ingredients"]]
  end

  test "invalid servings return field errors and roll back other meal changes" do
    meal = create_meal("Soup", :lunch, servings: 2)
    [0, -1, 101, 1.5, "2.5", "2people", nil, true, [], {}, 2**63].each do |invalid|
      put "/api/meals/#{meal.id}", params: { name: "Changed", servings: invalid }, as: :json
      assert assert_error(:unprocessable_content, "validation_failed", invalid.inspect).dig("fields", "servings").present?,
        invalid.inspect
      assert_equal ["Soup", 2], [meal.reload.name, meal.servings]
    end
  end

  test "a meal needs at least one known meal type" do
    { nil => "blank", [] => "blank", ["brunch"] => "inclusion", [1] => "inclusion",
      ["dinner", "brunch"] => "inclusion" }.each do |invalid, code|
      params = { servings: 1, name: "Soup" }
      params[:meal_types] = invalid unless invalid.nil?
      assert_no_difference "Meal.count" do
        post "/api/meals", params: params, as: :json
      end
      assert_field_error("meal_types", code, invalid.inspect)
    end

    meal = create_meal("Soup", :dinner)
    put "/api/meals/#{meal.id}", params: { name: "Changed", meal_types: [] }, as: :json
    assert_response :unprocessable_content
    assert_equal ["Soup", ["dinner"]], [meal.reload.name, meal.meal_types]

    put "/api/meals/#{meal.id}", params: { name: "Soup", servings: 1, meal_types: %w[dinner breakfast] }, as: :json
    assert_response :ok
    assert_equal %w[breakfast dinner], response.parsed_body.dig("data", "meal_types")
  end

  test "preferences are stored Monday first, and all seven mean any day" do
    post "/api/meals", params: { servings: 1, name: "Pizza", meal_types: ["dinner"],
      preferred_days: %w[sunday friday saturday friday] }, as: :json
    assert_response :created
    id = response.parsed_body.dig("data", "id")
    assert_equal %w[friday saturday sunday], response.parsed_body.dig("data", "preferred_days")

    put "/api/meals/#{id}", params: { servings: 1, name: "Pizza", meal_types: ["dinner"], preferred_days: Weekday::NAMES },
      as: :json
    assert_response :ok
    assert_equal [], response.parsed_body.dig("data", "preferred_days")
    assert_empty MealPreferredWeekday.where(meal_id: id)
  end

  test "invalid preferences return 422 without changing the meal" do
    meal = create_meal("Pizza", :dinner, preferred_days: %i[friday])
    [%w[funday], [1], "friday", nil, { friday: true }, [["friday"]]].each do |invalid|
      put "/api/meals/#{meal.id}", params: { name: "Changed", preferred_days: invalid }, as: :json
      assert_field_error("preferred_days", "invalid", invalid.inspect)
      assert_equal ["Pizza", %w[friday]], [meal.reload.name, meal.preferred_days]
    end
  end

  test "names are unique among active meals, and blank text and URLs are stored as null" do
    bean_toast = create_meal("Bean toast", :breakfast)
    post "/api/meals", params: { servings: 1, name: " bean toast ", meal_types: ["breakfast"] }, as: :json
    error = assert_field_error("name", "taken")
    assert_equal [{ "code" => "taken", "meal_id" => bean_toast.id }], error.dig("fields", "name")

    other = create_meal("Other", :dinner)
    post "/api/meals", params: { id: other.id, servings: 1, name: "Soup", instructions: " ", recipe_url: " ", meal_types: ["lunch"] }, as: :json
    assert_response :created
    created = response.parsed_body.fetch("data")
    assert_not_equal other.id, created["id"]
    assert_equal [nil, nil], created.values_at("instructions", "recipe_url")

    put "/api/meals/#{created["id"]}", params: { recipe_url: "javascript:alert(1)" }, as: :json
    assert_field_error("recipe_url", "invalid")
  end

  test "deleting a meal archives it: menus keep it and the library lists it separately" do
    meal = create_meal("Stew", :dinner)
    create_meal("Oatmeal", :breakfast)
    slot = schedule_meal(create_menu, meal, weekday: :monday)

    assert_no_difference "Meal.count" do
      delete "/api/meals/#{meal.id}", as: :json
    end
    assert_response :no_content
    assert_empty response.body
    assert meal.reload.archived?
    assert_equal meal.id, slot.reload.meal_id

    get "/api/meals", as: :json
    assert_equal ["Oatmeal"], response.parsed_body.fetch("data").pluck("name")
    get "/api/meals?archived=true", as: :json
    assert_equal ["Stew"], response.parsed_body.fetch("data").pluck("name")
    get "/api/meals/#{meal.id}", as: :json
    assert_response :ok
    assert response.parsed_body.dig("data", "archived_at").present?
  end

  test "lists active meals by accent- and case-insensitive name" do
    ["tacos", "Éclair", "apple", "Muffin"].each { |name| create_meal(name, :dinner) }
    get "/api/meals", as: :json
    assert_equal ["apple", "Éclair", "Muffin", "tacos"], response.parsed_body.fetch("data").pluck("name")
  end

  test "missing and malformed meal ids return 404" do
    ["0", SecureRandom.uuid_v7].each do |id|
      %i[get put delete].each do |verb|
        public_send(verb, "/api/meals/#{id}", as: :json)
        assert_equal({ "error" => { "code" => "meal_not_found" } }, response.parsed_body)
        assert_response :not_found
      end
    end
  end

  test "a null character is reported on the recipe row that has it" do
    row = { name: "Rice", quantity: "1", unit: "g" }
    assert_no_difference ["Meal.count", "Ingredient.count"] do
      post "/api/meals", params: { name: "Soup", servings: 1, meal_types: ["dinner"],
        ingredients: [row, row.merge(note: "diced\u0000")] }, as: :json
    end
    assert_field_error "ingredients[1].note", "invalid"
  end

  test "the meal list runs the same queries for one meal as for many" do
    carrot = create_listed_ingredient("Carrot")
    create_buying(carrot, buy_by: "package", package_name: "bag", package_size: 1, package_size_unit: "kg")
    add_recipe_row(create_meal("Soup", :lunch, preferred_days: %i[monday]), carrot, 1, :package)
    get "/api/me"
    assert_response :ok
    one = count_selects { get "/api/meals", as: :json }

    4.times do |index|
      meal = create_meal("Stew #{index}", :dinner, :lunch, preferred_days: %i[friday])
      onion = create_ingredient("Onion #{index}")
      create_buying(onion, buy_by: "package", package_name: "bag", package_size: 1, package_size_unit: "kg")
      add_recipe_row(meal, onion, 1, :package)
      add_recipe_row(meal, carrot, 50)
    end
    assert_equal one, count_selects { get "/api/meals", as: :json }
    assert_equal 5, response.parsed_body.fetch("data").size
  end
end
