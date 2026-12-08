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
    assert_equal [[earlier.id, "Arancini", false], [unused.id, "Pasta", false]],
      response.parsed_body.fetch("data").map { |meal| meal.values_at("id", "name", "outside_preferred_days") }

    replacement = { expected_meal_id: @rice.id, meal_id: unused.id }
    post "#{path}/replace_with_unused_meal", params: replacement, as: :json
    assert_response :ok
    assert_equal unused.id, @slot.reload.meal_id

    post "#{path}/replace_with_unused_meal", params: replacement, as: :json
    error = assert_error(:conflict, "stale_slot")
    assert_equal({ "slot_id" => @slot.id, "meal_id" => unused.id }, error.fetch("details"))
  end

  test "replacement rejects archived meals and meals scheduled elsewhere in the week" do
    archived = create_meal("Archived", :lunch)
    archived.archive!
    post "#{@path}/#{@slot.id}/replace_with_unused_meal", params: { expected_meal_id: @rice.id, meal_id: archived.id }, as: :json
    assert_field_error("meal_id", "archived")
    post "#{@path}/#{@slot.id}/replace_with_unused_meal", params: { expected_meal_id: @rice.id, meal_id: SecureRandom.uuid_v7 },
      as: :json
    assert_field_error("meal_id", "not_found")

    tuesday = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :lunch)
    post "#{@path}/#{@slot.id}/replace_with_unused_meal", params: { expected_meal_id: @rice.id, meal_id: @soup.id }, as: :json
    assert_equal({ "error" => { "code" => "meal_already_scheduled", "details" => { "slot_ids" => [tuesday.id] } } },
      response.parsed_body)
    assert_response :conflict
    assert_equal @rice.id, @slot.reload.meal_id
  end

  test "replacement needs the slot's current meal and a slot in the requested menu" do
    [1, "rice", nil].each do |invalid|
      post "#{@path}/#{@slot.id}/replace_with_unused_meal", params: { expected_meal_id: invalid, meal_id: @soup.id }, as: :json
      assert_error(:conflict, "stale_slot", invalid.inspect)
    end

    post "#{@path}/1/replace_with_unused_meal", params: { expected_meal_id: @rice.id, meal_id: @soup.id }, as: :json
    assert_equal({ "slot_id" => "1" }, assert_error(:not_found, "slot_not_found").fetch("details"))

    other_menu = create_menu(Date.new(2026, 11, 23))
    path = "/menus/#{other_menu.id}/meal_assignments/#{@slot.id}"
    get "#{path}/replacement_candidates"
    assert_error(:not_found, "slot_not_found")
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

    patch @path, params: swap, as: :json
    error = assert_error(:conflict, "stale_slot")
    assert_equal({ "slot_id" => @slot.id, "meal_id" => @soup.id }, error.fetch("details"))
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
    assert_error(:conflict, "stale_slot")
    assert_equal [@rice.id, @soup.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
  end

  test "missing menus and assignments outside the menu return 404" do
    other_slot = schedule_meal(create_menu(Date.new(2026, 11, 23)), @soup, weekday: :tuesday, meal_type: :breakfast)

    [SecureRandom.uuid_v7, "0"].each do |id|
      patch "/menus/#{id}/meal_assignments", params: { assignments: [edit(@slot, @soup), edit(other_slot, @rice)] }, as: :json
      assert_error(:not_found, "menu_not_found")
    end

    patch @path, params: { assignments: [edit(@slot, @soup), edit(other_slot, @rice)] }, as: :json
    assert_error(:not_found, "slot_not_found")
    assert_equal [@rice.id, @soup.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
  end

  test "a swap needs two entries naming two slots and reports rule failures with details" do
    other_slot = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
    patch @path
    assert_error(:unprocessable_content, "invalid_payload")

    valid = edit(@slot, @soup)
    [nil, {}, [], [valid], [valid, nil], [valid, valid, valid], [valid, "x"]].each do |assignments|
      patch @path, params: { assignments: assignments }, as: :json
      assert_error(:unprocessable_content, "invalid_payload", assignments.inspect)
    end

    patch @path, params: { assignments: [valid, valid] }, as: :json
    assert_equal({ "reason" => "same_slot" }, assert_error(:unprocessable_content, "invalid_swap").fetch("details"))

    MealMealType.where(meal: @rice, meal_type: "breakfast").delete_all
    patch @path, params: { assignments: [valid, edit(other_slot, @rice)] }, as: :json
    assert_equal({ "slot_id" => other_slot.id, "meal_id" => @rice.id, "meal_type" => "breakfast" },
      assert_error(:unprocessable_content, "incompatible_meal_type").fetch("details"))
    assert_equal [@rice.id, @soup.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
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
