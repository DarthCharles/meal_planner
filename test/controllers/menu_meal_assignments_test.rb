require "test_helper"

class MenuMealAssignmentsTest < ActionDispatch::IntegrationTest
  setup do
    @menu = create_menu(Date.new(2026, 11, 16))
    @rice = create_meal("Rice", :breakfast, :lunch)
    @soup = create_meal("Soup", :lunch, :breakfast)
    @slot = schedule_meal(@menu, @rice, weekday: :monday, meal_type: :lunch)
    @path = "/menus/#{@menu.id}/meal_assignments"
  end

  test "replacement updates full reads and the shopping preview while keeping the slot" do
    add_recipe_row(@rice, "White rice", 100)
    add_recipe_row(@soup, "Carrot", 150)
    @soup.meal_preferred_weekdays.create!(weekday: 7)

    post "#{@path}/#{@slot.id}/replace_with_unused_meal", params: edit(@slot, @soup).except(:assignment_id), as: :json
    assert_response :ok
    updated = response.parsed_body.fetch("data")
    assert_equal @menu.id, updated.fetch("id")
    monday = updated.dig("days", 0, "meals").sole
    assert_equal [@soup.id, @slot.id, "lunch", ["sunday"], true],
      monday.values_at("id", "assignment_id", "meal_type", "preferred_days", "outside_preferred_days")
    assert_equal [@soup.id, 1, "lunch"], [@slot.reload.meal_id, @slot.weekday, @slot.meal_type]

    get "/menus/#{@menu.id}"
    assert_equal updated, response.parsed_body.fetch("data")
    get "/menus/home", params: { date: "2026-11-16" }
    assert_equal updated, response.parsed_body.dig("data", "current_menu")
    assert_equal [["Carrot", "150"]], shopping_preview.fetch("items").map { |item| item.values_at("name", "quantity") }
  end

  test "lists active compatible unused candidates by name and saves one" do
    schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
    unused = create_meal("Pasta", :lunch)
    create_meal("Archived rice", :lunch).archive!
    create_meal("Oatmeal", :breakfast)
    earlier = create_meal("Arancini", :lunch)
    path = "#{@path}/#{@slot.id}"

    get "#{path}/replacement_candidates"
    assert_response :ok
    assert_equal [{ "id" => earlier.id, "name" => "Arancini" }, { "id" => unused.id, "name" => "Pasta" }],
      response.parsed_body.fetch("data")

    replacement = { expected_meal_id: @rice.id, meal_id: unused.id }
    post "#{path}/replace_with_unused_meal", params: replacement, as: :json
    assert_response :ok
    assert_equal unused.id, @slot.reload.meal_id

    post "#{path}/replace_with_unused_meal", params: replacement, as: :json
    assert_response :conflict
    assert_equal "stale_assignment", response.parsed_body.fetch("code")
  end

  test "replacement rejects archived meals and meals scheduled elsewhere in the week" do
    archived = create_meal("Archived", :lunch)
    archived.archive!
    post "#{@path}/#{@slot.id}/replace_with_unused_meal", params: { expected_meal_id: @rice.id, meal_id: archived.id }, as: :json
    assert_response :unprocessable_content
    assert_equal "meal_not_found", response.parsed_body.fetch("code")

    schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :lunch)
    post "#{@path}/#{@slot.id}/replace_with_unused_meal", params: { expected_meal_id: @rice.id, meal_id: @soup.id },
      headers: { "Accept-Language" => "es" }, as: :json
    assert_response :conflict
    assert_equal "meal_already_scheduled", response.parsed_body.fetch("code")
    assert_equal ["Esa comida ya está programada en este menú."], response.parsed_body.dig("errors", "assignments")
    assert_equal @rice.id, @slot.reload.meal_id
  end

  test "replacement requires UUID meal IDs and an assignment in the requested menu" do
    [1, "rice", nil].each do |invalid|
      post "#{@path}/#{@slot.id}/replace_with_unused_meal", params: { expected_meal_id: invalid, meal_id: @soup.id }, as: :json
      assert_response :unprocessable_content
      assert_equal "invalid_replacement_payload", response.parsed_body.fetch("code")
    end

    post "#{@path}/1/replace_with_unused_meal", params: { expected_meal_id: @rice.id, meal_id: @soup.id }, as: :json
    assert_response :unprocessable_content
    assert_equal "invalid_assignment_id", response.parsed_body.fetch("code")

    other_menu = create_menu(Date.new(2026, 11, 23))
    path = "/menus/#{other_menu.id}/meal_assignments/#{@slot.id}"
    get "#{path}/replacement_candidates"
    assert_response :not_found
    assert_equal "assignment_not_found", response.parsed_body.fetch("code")
    post "#{path}/replace_with_unused_meal", params: { expected_meal_id: @rice.id, meal_id: @soup.id }, as: :json
    assert_response :not_found
    assert_equal @rice.id, @slot.reload.meal_id
  end

  test "cross-day swap keeps slot types and shopping totals and rejects a replay" do
    other_slot = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
    add_recipe_row(@rice, "White rice", 100)
    add_recipe_row(@soup, "Carrot", 150)
    original_preview = shopping_preview
    swap = { assignments: [edit(@slot, @soup), edit(other_slot, @rice)] }

    patch @path, params: swap, as: :json
    assert_response :ok
    days = response.parsed_body.fetch("data").fetch("days")
    assert_equal [[@soup.id, @slot.id, "lunch"]], days[0]["meals"].pluck("id", "assignment_id", "meal_type")
    assert_equal [[@rice.id, other_slot.id, "breakfast"]], days[1]["meals"].pluck("id", "assignment_id", "meal_type")
    assert_equal original_preview, shopping_preview

    patch @path, params: swap, headers: { "Accept-Language" => "es" }, as: :json
    assert_response :conflict
    assert_equal({ "code" => "stale_assignment",
      "errors" => { "assignments" => ["La comida programada ha cambiado. Vuelve a cargar el menú e inténtalo de nuevo."] } },
      response.parsed_body)
    assert_equal [@soup.id, @rice.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
  end

  test "archived meals already in the menu can move between slots" do
    other_slot = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
    @soup.archive!
    patch @path, params: { assignments: [edit(@slot, @soup), edit(other_slot, @rice)] }, as: :json
    assert_response :ok
    assert_equal [@soup.id, @rice.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
  end

  test "a stale second entry leaves the first assignment alone" do
    other_slot = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
    stale = edit(other_slot, @rice).merge(expected_meal_id: @rice.id)

    patch @path, params: { assignments: [edit(@slot, @soup), stale] }, as: :json
    assert_response :conflict
    assert_equal "stale_assignment", response.parsed_body.fetch("code")
    assert_equal [@rice.id, @soup.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
  end

  test "missing menus and assignments outside the menu return 404" do
    other_slot = schedule_meal(create_menu(Date.new(2026, 11, 23)), @soup, weekday: :tuesday, meal_type: :breakfast)

    [SecureRandom.uuid_v7, "0"].each do |id|
      patch "/menus/#{id}/meal_assignments", params: { assignments: [edit(@slot, @soup)] }, as: :json
      assert_response :not_found
      assert_equal "menu_not_found", response.parsed_body.fetch("code")
    end

    patch @path, params: { assignments: [edit(@slot, @soup), edit(other_slot, @rice)] }, as: :json
    assert_response :not_found
    assert_equal "assignment_not_found", response.parsed_body.fetch("code")
    assert_equal [@rice.id, @soup.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
  end

  test "invalid batches return 422 and leave occupied slots alone" do
    patch @path
    assert_response :unprocessable_content
    assert_equal "invalid_payload", response.parsed_body.fetch("code")

    valid = edit(@slot, @soup)
    invalid = [nil, {}, [], [valid], [valid, nil], [valid, valid, valid], [valid.except(:meal_id)]]
    invalid += [0, -1, true, "2", 2.0, @soup.id.upcase + "x"].map { |id| [valid, valid.merge(meal_id: id)] }
    invalid.each do |assignments|
      patch @path, params: { assignments: assignments }, as: :json
      assert_response :unprocessable_content
      assert_equal "invalid_payload", response.parsed_body.fetch("code"), assignments.inspect
    end

    patch @path, params: { assignments: [valid, valid] }, as: :json
    assert_response :unprocessable_content
    assert_equal "duplicate_assignment", response.parsed_body.fetch("code")
    assert_equal @rice.id, @slot.reload.meal_id
  end

  private

  def edit(slot, meal)
    { assignment_id: slot.id, expected_meal_id: slot.meal_id, meal_id: meal.id }
  end

  def shopping_preview
    get "/menus/#{@menu.id}/shopping_list"
    assert_response :ok
    response.parsed_body.fetch("data")
  end
end
