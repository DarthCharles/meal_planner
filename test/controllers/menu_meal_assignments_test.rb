require "test_helper"

class MenuMealAssignmentsTest < ActionDispatch::IntegrationTest
  setup do
    notices = [{ "meal_name" => "Rice", "weekday" => "monday", "preferred_days" => ["friday"] }]
    @menu = Menu.create!(from: Time.utc(2026, 11, 16), to: Time.utc(2026, 11, 22, 23, 59, 59),
      generation_notices: notices)
    @monday = @menu.days.create!(weekday: Weekday.find_or_create_by!(name: "monday"))
    @tuesday = @menu.days.create!(weekday: Weekday.find_or_create_by!(name: "tuesday"))
    @rice = create_meal("Rice", "breakfast", "lunch")
    @soup = create_meal("Soup", "lunch", "breakfast")
    @breakfast_type = MealType.find_by!(description: "breakfast")
    @lunch_type = MealType.find_by!(description: "lunch")
    @breakfast_type.update!(schedule_order: 10)
    @lunch_type.update!(schedule_order: 20)
    @slot = @monday.daily_meals.create!(meal: @rice, meal_type: @lunch_type)
    @path = "/menus/#{@menu.id}/meal_assignments"
  end

  test "replacement updates full reads and the shopping list while keeping the occupied lunch slot" do
    add_ingredient(@rice, "White rice", 100)
    add_ingredient(@soup, "Carrot", 150)
    Weekday.find_or_create_by!(name: "sunday")
    @soup.update!(preferred_days: ["sunday"])

    get "/menus/#{@menu.id}"
    assert_response :ok
    original = response.parsed_body.fetch("data")
    assert_equal [[@rice.id, @slot.id, @lunch_type.id]], scheduled_meal_slots(original, @monday)

    patch @path, params: { assignments: [edit(@slot, @soup)] }, as: :json
    assert_response :ok
    updated = response.parsed_body.fetch("data")
    assert_equal @menu.id, updated.fetch("id")
    assert_not_empty original.fetch("generation_notices")
    assert_equal original.fetch("generation_notices"), updated.fetch("generation_notices")
    assert_equal ["sunday"], serialized_day(updated, @monday).dig("meals", 0, "preferred_days")
    assert_equal [[@soup.id, @slot.id, @lunch_type.id]], scheduled_meal_slots(updated, @monday)
    scheduled_meal = serialized_day(updated, @monday).fetch("meals").sole
    assert_equal [@lunch_type.id, "lunch"], scheduled_meal.values_at("meal_type_id", "meal_type")
    assert_empty serialized_day(updated, @tuesday).fetch("meals")
    @slot.reload
    assert_equal [@monday.id, @soup.id, @lunch_type.id], [@slot.day_id, @slot.meal_id, @slot.meal_type_id]

    get "/menus/#{@menu.id}"
    assert_response :ok
    assert_equal updated, response.parsed_body.fetch("data")

    get "/menus/home", params: { date: "2026-11-16" }
    assert_response :ok
    assert_equal updated, response.parsed_body.dig("data", "current_menu")

    items = shopping_list.fetch("items")
    assert_equal ["Carrot"], items.pluck("name")
    assert_equal ["150.0"], items.pluck("quantity")
  end

  test "a lunch created through the days API can be replaced in its saved slot" do
    wednesday = Weekday.find_or_create_by!(name: "wednesday")
    lunch = create_meal("Pasta", "lunch")
    post "/days", params: { menu_id: @menu.id, weekday_id: wednesday.id, meal_ids: [lunch.id] }, as: :json
    assert_response :ok
    day = response.parsed_body.fetch("data")
    assignment = day.fetch("meals").sole
    assert_equal lunch.id, assignment.fetch("id")
    assert_equal [@lunch_type.id, "lunch"], assignment.values_at("meal_type_id", "meal_type")

    patch @path, params: { assignments: [{
      assignment_id: assignment.fetch("assignment_id"), expected_meal_id: lunch.id, meal_id: @soup.id
    }] }, as: :json
    assert_response :ok
    updated_day = response.parsed_body.dig("data", "days").find { |entry| entry.fetch("id") == day.fetch("id") }
    assert_equal [[@soup.id, assignment.fetch("assignment_id"), @lunch_type.id]],
      updated_day.fetch("meals").pluck("id", "assignment_id", "meal_type_id")
  end

  test "lists compatible unused candidates and saves the requested candidate" do
    @tuesday.daily_meals.create!(meal: @soup, meal_type: @breakfast_type)
    unused = create_meal("Pasta", "lunch")
    create_meal("Oatmeal", "breakfast")
    add_ingredient(@rice, "White rice", 100)
    add_ingredient(unused, "Pasta", 150)
    path = "#{@path}/#{@slot.id}"

    get "#{path}/replacement_candidates"
    assert_response :ok
    assert_equal [{ "id" => unused.id, "name" => unused.name }], response.parsed_body.fetch("data")
    assert_equal @rice.id, @slot.reload.meal_id

    replacement = { expected_meal_id: @rice.id, meal_id: unused.id }
    post "#{path}/replace_with_unused_meal", params: replacement, as: :json
    assert_response :ok
    updated = response.parsed_body.fetch("data")
    assert_equal @menu.id, updated.fetch("id")
    assert_equal [[unused.id, @slot.id, @lunch_type.id]], scheduled_meal_slots(updated, @monday)
    assert_equal [@soup.id], serialized_day(updated, @tuesday).fetch("meals").pluck("id")
    assert_equal ["Pasta"], shopping_list.fetch("items").pluck("name")

    post "#{path}/replace_with_unused_meal", params: replacement, as: :json
    assert_response :conflict
    assert_equal "stale_assignment", response.parsed_body.fetch("code")
    assert_equal unused.id, @slot.reload.meal_id
  end

  test "replacement rejects a candidate scheduled elsewhere in the week after the list was loaded" do
    path = "#{@path}/#{@slot.id}"
    get "#{path}/replacement_candidates"
    assert_response :ok
    assert_includes response.parsed_body.fetch("data").pluck("id"), @soup.id

    @tuesday.daily_meals.create!(meal: @soup, meal_type: @lunch_type)
    post "#{path}/replace_with_unused_meal", params: { expected_meal_id: @rice.id, meal_id: @soup.id },
      headers: { "Accept-Language" => "es" }, as: :json
    assert_response :conflict
    assert_equal "meal_already_scheduled", response.parsed_body.fetch("code")
    assert_equal ["Esa comida ya está programada en este menú."],
      response.parsed_body.dig("errors", "assignments")
    assert_equal @rice.id, @slot.reload.meal_id

    get "#{path}/replacement_candidates"
    assert_response :ok
    assert_empty response.parsed_body.fetch("data")
  end

  test "replacement requires numeric JSON meal IDs and an assignment in the requested menu" do
    post "#{@path}/#{@slot.id}/replace_with_unused_meal",
      params: { expected_meal_id: @rice.id.to_s, meal_id: @soup.id }, as: :json
    assert_response :unprocessable_entity
    assert_equal "invalid_replacement_payload", response.parsed_body.fetch("code")

    other_menu = Menu.create!(from: @menu.from, to: @menu.to)
    path = "/menus/#{other_menu.id}/meal_assignments/#{@slot.id}"
    get "#{path}/replacement_candidates"
    assert_response :not_found
    assert_equal "assignment_not_found", response.parsed_body.fetch("code")

    post "#{path}/replace_with_unused_meal", params: { expected_meal_id: @rice.id, meal_id: @soup.id }, as: :json
    assert_response :not_found
    assert_equal "assignment_not_found", response.parsed_body.fetch("code")
    assert_equal @rice.id, @slot.reload.meal_id
  end

  test "cross-day swap preserves assignment metadata and shopping totals and rejects a replay" do
    other_slot = @tuesday.daily_meals.create!(meal: @soup, meal_type: @breakfast_type)
    add_ingredient(@rice, "White rice", 100)
    add_ingredient(@soup, "Carrot", 150)
    original_list = shopping_list
    swap = { assignments: [edit(@slot, @soup), edit(other_slot, @rice)] }

    patch @path, params: swap, as: :json
    assert_response :ok
    updated = response.parsed_body.fetch("data")
    assert_equal [[@soup.id, @slot.id, @lunch_type.id]], scheduled_meal_slots(updated, @monday)
    assert_equal [[@rice.id, other_slot.id, @breakfast_type.id]], scheduled_meal_slots(updated, @tuesday)
    assert_equal original_list, shopping_list

    patch @path, params: swap, headers: { "Accept-Language" => "es" }, as: :json
    assert_response :conflict
    assert_equal "es", response.headers["Content-Language"]
    assert_equal({
      "code" => "stale_assignment",
      "errors" => { "assignments" => ["La comida programada ha cambiado. Vuelve a cargar el menú e inténtalo de nuevo."] }
    }, response.parsed_body)
    assert_equal [@soup.id, @rice.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
  end

  test "a stale second entry leaves the first assignment alone" do
    other_slot = @tuesday.daily_meals.create!(meal: @soup, meal_type: @breakfast_type)
    stale = edit(other_slot, @rice).merge(expected_meal_id: @rice.id)

    patch @path, params: { assignments: [edit(@slot, @soup), stale] }, as: :json
    assert_response :conflict
    assert_equal "stale_assignment", response.parsed_body.fetch("code")
    assert_equal [@rice.id, @soup.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
  end

  test "missing menus and assignments outside the menu return localized 404 responses" do
    other_menu = Menu.create!(from: @menu.from, to: @menu.to)
    other_day = other_menu.days.create!(weekday: @tuesday.weekday)
    other_slot = other_day.daily_meals.create!(meal: @soup, meal_type: @breakfast_type)

    patch "/menus/0/meal_assignments", params: { assignments: [edit(@slot, @soup)] }, as: :json
    assert_response :not_found
    assert_equal "menu_not_found", response.parsed_body.fetch("code")
    assert response.parsed_body.dig("errors", "assignments").present?

    patch @path, params: { assignments: [edit(@slot, @soup), edit(other_slot, @rice)] },
      headers: { "Accept-Language" => "es" }, as: :json
    assert_response :not_found
    assert_equal "assignment_not_found", response.parsed_body.fetch("code")
    assert_equal ["No se encontró una de las comidas programadas en este menú."],
      response.parsed_body.dig("errors", "assignments")
    assert_equal [@rice.id, @soup.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
  end

  test "invalid batches return 422 and leave occupied slots alone" do
    patch @path
    assert_response :unprocessable_entity
    assert_equal "invalid_payload", response.parsed_body.fetch("code")

    valid = edit(@slot, @soup)
    invalid = [nil, {}, [], [valid, nil], [valid, valid, valid], [valid.except(:meal_id)]]
    invalid += [0, -1, true, "2", 2.0].map { |id| [valid.merge(meal_id: id)] }

    invalid.each do |assignments|
      patch @path, params: { assignments: assignments }, as: :json
      assert_response :unprocessable_entity
      assert_equal "invalid_payload", response.parsed_body.fetch("code")
    end

    patch @path, params: { assignments: [valid, valid] }, as: :json
    assert_response :unprocessable_entity
    assert_equal "duplicate_assignment", response.parsed_body.fetch("code")

    patch @path, params: { assignments: [valid.merge(meal_id: 2**31 - 1)] }, as: :json
    assert_response :unprocessable_entity
    assert_equal "meal_not_found", response.parsed_body.fetch("code")
    assert_equal @rice.id, @slot.reload.meal_id
  end

  private

  def create_meal(name, *types)
    meal = Meal.create!(name: name, description: "Recipe", servings: 1)
    meal.meal_types = types.map { |type| MealType.find_or_create_by!(description: type) }
    meal
  end

  def add_ingredient(meal, name, quantity)
    unit = Unit.find_or_create_by!(code: "g") { |record| record.name = "grams" }
    meal.meal_ingredients.create!(ingredient: Ingredient.create!(name: name), unit: unit, quantity: quantity)
  end

  def edit(slot, meal)
    { assignment_id: slot.id, expected_meal_id: slot.meal_id, meal_id: meal.id }
  end

  def serialized_day(menu, day)
    menu.fetch("days").find { |entry| entry.fetch("id") == day.id }
  end

  def scheduled_meal_slots(menu, day)
    serialized_day(menu, day).fetch("meals").pluck("id", "assignment_id", "meal_type_id")
  end

  def shopping_list
    get "/menus/#{@menu.id}/shopping_list"
    assert_response :ok
    response.parsed_body.fetch("data")
  end
end
