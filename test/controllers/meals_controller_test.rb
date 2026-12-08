require "test_helper"

class MealsControllerTest < ActionDispatch::IntegrationTest
  setup do
    Meal::WEEKDAY_NAMES.each { |name| Weekday.find_or_create_by!(name: name) }
  end

  test "creation requires servings and omitted updates preserve the saved value" do
    post "/meals", params: { name: "Soup", description: "Warm", meal_type_ids: meal_type_ids }, as: :json
    assert_response :unprocessable_entity
    assert response.parsed_body.dig("errors", "servings").present?
    post "/meals", params: { servings: 1, name: "Soup", description: "Warm", meal_type_ids: meal_type_ids }, as: :json
    assert_response :ok
    id = response.parsed_body.fetch("data").fetch("id")
    assert_equal 1, response.parsed_body.dig("data", "servings")
    meal = Meal.find(id)
    row = meal.meal_ingredients.create!(ingredient: Ingredient.create!(name: "Carrot"),
      unit: Unit.find_or_create_by!(code: "g") { |unit| unit.name = "grams" }, quantity: 100)
    patch "/meals/#{id}", params: { servings: 2 }, as: :json
    assert_response :ok
    assert_equal 2, response.parsed_body.dig("data", "servings")
    assert_equal 100, row.reload.quantity
    patch "/meals/#{id}", params: { name: "Updated soup" }, as: :json
    assert_response :ok
    assert_equal 2, Meal.find(id).servings
  end

  test "invalid servings return localized field errors and roll back other meal changes" do
    meal = Meal.create!(name: "Soup", description: "Warm", servings: 2)
    [0, -1, 1.5, "2.5", "2people", nil, true, [], {}].each do |invalid|
      patch "/meals/#{meal.id}", params: { name: "Changed", servings: invalid },
        headers: { "Accept-Language" => "es" }, as: :json
      assert_response :unprocessable_entity
      assert_equal ["debe ser un número entero positivo"], response.parsed_body.dig("errors", "servings")
      assert_equal "Soup", meal.reload.name
      assert_equal 2, meal.servings
    end
  end

  test "creates preferences and returns them in weekday order" do
    post "/meals", params: { servings: 1, name: "Pizza", description: "Cheesy", meal_type_ids: meal_type_ids, preferred_days: %w[sunday friday saturday friday] }, as: :json
    assert_response :ok
    meal = Meal.find(response.parsed_body["data"]["id"])
    assert_equal %w[friday saturday sunday], meal.reload.preferred_days
    get "/meals/#{meal.id}", as: :json
    assert_equal %w[friday saturday sunday], response.parsed_body["data"]["preferred_days"]
  end

  test "omitted preferences default to any day and updates preserve or clear them" do
    post "/meals", params: { servings: 1, name: "Pizza", description: "Cheesy", meal_type_ids: meal_type_ids }, as: :json
    assert_response :ok
    id = response.parsed_body["data"]["id"]
    assert_equal [], response.parsed_body["data"]["preferred_days"]
    patch "/meals/#{id}", params: { preferred_days: %w[monday thursday] }, as: :json
    assert_response :ok
    patch "/meals/#{id}", params: { name: "Custom pizza" }, as: :json
    assert_response :ok
    assert_equal %w[monday thursday], response.parsed_body["data"]["preferred_days"]
    patch "/meals/#{id}", params: { preferred_days: [] }, as: :json
    assert_response :ok
    assert_empty Meal.find(id).preferred_days
  end

  test "a meal needs at least one known meal type" do
    dinner_ids = meal_type_ids
    [nil, [], [0], ["dinner"], dinner_ids + [0]].each do |invalid|
      params = { servings: 1, name: "Soup", description: "Warm" }
      params[:meal_type_ids] = invalid unless invalid.nil?
      assert_no_difference "Meal.count" do
        post "/meals", params: params, as: :json
      end
      assert_response :unprocessable_entity
      assert response.parsed_body.dig("errors", "meal_type_ids").present?, invalid.inspect
    end

    post "/meals", params: { servings: 1, name: "Soup", description: "Warm", meal_type_ids: dinner_ids }, as: :json
    assert_response :ok
    meal = Meal.find(response.parsed_body.dig("data", "id"))
    patch "/meals/#{meal.id}", params: { name: "Changed", meal_type_ids: [] }, as: :json
    assert_response :unprocessable_entity
    assert_equal ["Soup", dinner_ids], [meal.reload.name, meal.meal_type_ids]

    untyped = Meal.create!(servings: 1, name: "Untyped", description: "Legacy")
    patch "/meals/#{untyped.id}", params: { name: "Still untyped" }, as: :json
    assert_response :unprocessable_entity
    assert response.parsed_body.dig("errors", "meal_type_ids").present?
  end

  test "ignores a client id and stores blank notes and recipe URLs as null" do
    other = Meal.create!(servings: 1, name: "Other", description: "Kept")
    unit = Unit.find_or_create_by!(code: "g") { |record| record.name = "grams" }
    post "/meals", params: { id: other.id, servings: 1, name: "Soup", description: "Warm", recipe_url: " ",
      meal_type_ids: meal_type_ids, ingredients: [{ name: "Carrot", quantity: 1, unit: unit.code, preparation_note: "" }] },
      as: :json
    assert_response :ok
    created = response.parsed_body.fetch("data")
    assert_not_equal other.id, created.fetch("id")
    assert_equal "Other", other.reload.name
    assert_nil created.fetch("recipe_url")
    assert_nil created.dig("ingredients", 0, "preparation_note")
  end

  test "lists meals by case-insensitive name" do
    Meal.destroy_all
    %w[tacos Avena Molletes].each do |name|
      Meal.create!(servings: 1, name: name, description: "Recipe")
    end
    get "/meals", as: :json
    assert_response :ok
    assert_equal %w[Avena Molletes tacos], response.parsed_body.fetch("data").pluck("name")
  end

  test "invalid preferences return 422 without changing the meal" do
    meal = Meal.create!(servings: 1, name: "Pizza", description: "Cheesy", preferred_days: %w[friday])
    [%w[funday], [1], "friday", nil, { friday: true }, [["friday"]]].each do |invalid|
      patch "/meals/#{meal.id}", params: { name: "Changed", preferred_days: invalid }, as: :json
      assert_response :unprocessable_entity
      assert response.parsed_body["errors"]["preferred_days"].present?
      assert_equal "Pizza", meal.reload.name
      assert_equal %w[friday], meal.preferred_days
    end
  end
end
