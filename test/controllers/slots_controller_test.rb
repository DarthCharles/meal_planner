require "test_helper"

class SlotsControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  setup do
    @menu = create_menu(Date.new(2026, 11, 16))
    @rice = create_meal("Rice", :breakfast, :lunch)
    @soup = create_meal("Soup", :lunch, :breakfast)
    @slot = schedule_meal(@menu, @rice, weekday: :monday, meal_type: :lunch)
    @slots = "/api/menus/#{@menu.id}/slots"
    @swaps = "/api/menus/#{@menu.id}/swaps"
  end

  test "replacement updates full reads and the shopping preview while keeping the slot" do
    add_recipe_row(@rice, "White rice", 100)
    add_recipe_row(@soup, "Carrot", 150)
    @soup.meal_preferred_weekdays.create!(weekday: 7)

    patch "#{@slots}/#{@slot.id}", params: { expected_meal_id: @rice.id, meal_id: @soup.id }, as: :json
    assert_response :ok
    updated = response.parsed_body.fetch("data")
    assert_equal @menu.id, updated.fetch("id")
    monday = updated.dig("days", 0, "slots").sole
    assert_equal [@slot.id, "lunch", true, @soup.id, ["sunday"]],
      [*monday.values_at("id", "meal_type", "outside_preferred_days"), *monday.fetch("meal").values_at("id", "preferred_days")]
    assert_equal [@soup.id, 1, "lunch"], [@slot.reload.meal_id, @slot.weekday, @slot.meal_type]

    get "/api/menus/#{@menu.id}"
    assert_equal updated, response.parsed_body.fetch("data")
    get "/api/home", params: { date: "2026-11-16" }
    assert_equal updated, response.parsed_body.dig("data", "current_menu")
    assert_equal [["Carrot", "150"]], shopping_preview.fetch("items").map { |item| item.values_at("name_en", "quantity") }
  end

  test "lists active compatible unused candidates by name and saves one" do
    schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
    unused = create_meal("Pasta", :lunch)
    create_meal("Archived rice", :lunch).archive!
    create_meal("Oatmeal", :breakfast)
    earlier = create_meal("Arancini", :lunch)
    path = "#{@slots}/#{@slot.id}"

    get "#{path}/options"
    assert_response :ok
    options = response.parsed_body.fetch("data")
    assert_equal @slot.id, options.fetch("slot_id")
    assert_equal [[earlier.id, "Arancini", false], [unused.id, "Pasta", false]],
      options.fetch("replacements").map { |meal| meal.values_at("id", "name", "outside_preferred_days") }

    replacement = { expected_meal_id: @rice.id, meal_id: unused.id }
    patch path, params: replacement, as: :json
    assert_response :ok
    assert_equal unused.id, @slot.reload.meal_id

    patch path, params: replacement, as: :json
    error = assert_error(:conflict, "stale_slot")
    assert_equal({ "slot_id" => @slot.id, "meal_id" => unused.id }, error.fetch("details"))
  end

  test "replacement rejects archived meals and meals scheduled elsewhere in the week" do
    archived = create_meal("Archived", :lunch)
    archived.archive!
    patch "#{@slots}/#{@slot.id}", params: { expected_meal_id: @rice.id, meal_id: archived.id }, as: :json
    assert_field_error("meal_id", "archived")
    patch "#{@slots}/#{@slot.id}", params: { expected_meal_id: @rice.id, meal_id: SecureRandom.uuid_v7 },
      as: :json
    assert_field_error("meal_id", "not_found")

    tuesday = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :lunch)
    patch "#{@slots}/#{@slot.id}", params: { expected_meal_id: @rice.id, meal_id: @soup.id }, as: :json
    assert_equal({ "error" => { "code" => "meal_already_scheduled", "details" => { "slot_ids" => [tuesday.id] } } },
      response.parsed_body)
    assert_response :conflict
    assert_equal @rice.id, @slot.reload.meal_id
  end

  test "replacement needs the slot's current meal and a slot in the requested menu" do
    [1, "rice", nil].each do |invalid|
      patch "#{@slots}/#{@slot.id}", params: { expected_meal_id: invalid, meal_id: @soup.id }, as: :json
      assert_error(:conflict, "stale_slot", invalid.inspect)
    end

    patch "#{@slots}/1", params: { expected_meal_id: @rice.id, meal_id: @soup.id }, as: :json
    assert_equal({ "slot_id" => "1" }, assert_error(:not_found, "slot_not_found").fetch("details"))

    other_menu = create_menu(Date.new(2026, 11, 23))
    path = "/api/menus/#{other_menu.id}/slots/#{@slot.id}"
    get "#{path}/options"
    assert_error(:not_found, "slot_not_found")
    patch path, params: { expected_meal_id: @rice.id, meal_id: @soup.id }, as: :json
    assert_response :not_found
    assert_equal @rice.id, @slot.reload.meal_id
  end

  test "cross-day swap keeps slot types and shopping totals and rejects a replay" do
    other_slot = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
    add_recipe_row(@rice, "White rice", 100)
    add_recipe_row(@soup, "Carrot", 150)
    original_preview = shopping_preview
    swap = { a: ref(@slot), b: ref(other_slot) }

    post @swaps, params: swap, as: :json
    assert_response :ok
    days = response.parsed_body.fetch("data").fetch("days")
    assert_equal [[@slot.id, "lunch", @soup.id]], days[0]["slots"].map { |slot| [*slot.values_at("id", "meal_type"), slot.dig("meal", "id")] }
    assert_equal [[other_slot.id, "breakfast", @rice.id]], days[1]["slots"].map { |slot| [*slot.values_at("id", "meal_type"), slot.dig("meal", "id")] }
    assert_equal original_preview, shopping_preview

    post @swaps, params: swap, as: :json
    error = assert_error(:conflict, "stale_slot")
    assert_equal({ "slot_id" => @slot.id, "meal_id" => @soup.id }, error.fetch("details"))
    assert_equal [@soup.id, @rice.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
  end

  test "archived meals already in the menu can move between slots" do
    other_slot = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
    @soup.archive!
    post @swaps, params: { a: ref(@slot), b: ref(other_slot) }, as: :json
    assert_response :ok
    assert_equal [@soup.id, @rice.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
  end

  test "a stale second slot leaves the first one alone" do
    other_slot = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
    stale = ref(other_slot).merge(expected_meal_id: @rice.id)

    post @swaps, params: { a: ref(@slot), b: stale }, as: :json
    assert_error(:conflict, "stale_slot")
    assert_equal [@rice.id, @soup.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
  end

  test "missing menus and slots outside the menu return 404" do
    other_slot = schedule_meal(create_menu(Date.new(2026, 11, 23)), @soup, weekday: :tuesday, meal_type: :breakfast)

    [SecureRandom.uuid_v7, "0"].each do |id|
      post "/api/menus/#{id}/swaps", params: { a: ref(@slot), b: ref(other_slot) }, as: :json
      assert_error(:not_found, "menu_not_found")
      get "/api/menus/#{id}/slots/#{@slot.id}/options"
      assert_error(:not_found, "menu_not_found")
      patch "/api/menus/#{id}/slots/#{@slot.id}", params: { expected_meal_id: @rice.id, meal_id: @soup.id }, as: :json
      assert_error(:not_found, "menu_not_found")
    end

    post @swaps, params: { a: ref(@slot), b: ref(other_slot) }, as: :json
    assert_error(:not_found, "slot_not_found")
    assert_equal [@rice.id, @soup.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
  end

  test "a swap needs two slot objects and reports rule failures with details" do
    other_slot = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
    post @swaps
    assert_field_error("a", "invalid")

    valid = ref(@slot)
    [nil, [], "x", [valid]].each do |invalid|
      post @swaps, params: { a: valid, b: invalid }, as: :json
      assert_field_error("b", "invalid", invalid.inspect)
    end

    post @swaps, params: { a: valid, b: valid }, as: :json
    assert_equal({ "reason" => "same_slot" }, assert_error(:unprocessable_content, "invalid_swap").fetch("details"))

    MealMealType.where(meal: @rice, meal_type: "breakfast").delete_all
    post @swaps, params: { a: valid, b: ref(other_slot) }, as: :json
    assert_equal({ "slot_id" => other_slot.id, "meal_id" => @rice.id, "meal_type" => "breakfast" },
      assert_error(:unprocessable_content, "incompatible_meal_type").fetch("details"))
    assert_equal [@rice.id, @soup.id], [@slot.reload.meal_id, other_slot.reload.meal_id]
  end

  test "a swap that would put a meal on a day twice returns duplicate_daily_meal" do
    schedule_meal(@menu, @soup, weekday: :monday, meal_type: :breakfast)
    tuesday = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :lunch)

    post @swaps, params: { a: ref(@slot), b: ref(tuesday) }, as: :json
    assert_equal({ "error" => { "code" => "duplicate_daily_meal" } }, response.parsed_body)
    assert_response :unprocessable_content
    assert_equal [@rice.id, @soup.id], [@slot.reload.meal_id, tuesday.reload.meal_id]
  end

  test "options list the slots a swap accepts with both meals' preferred-day flags" do
    tuesday = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
    @rice.meal_preferred_weekdays.create!(weekday: 1)
    get "#{@slots}/#{@slot.id}/options"
    assert_response :ok
    assert_equal [{ "slot_id" => tuesday.id, "weekday" => "tuesday", "date" => "2026-11-17", "meal_type" => "breakfast",
      "meal" => { "id" => @soup.id, "name" => "Soup" }, "outside_preferred_days" => false,
      "current_meal_outside_preferred_days" => true }], response.parsed_body.dig("data", "swaps")

    post @swaps, params: { a: ref(@slot), b: ref(tuesday) }, as: :json
    assert_response :ok
  end

  private

  def ref(slot)
    { slot_id: slot.id, expected_meal_id: slot.meal_id }
  end

  def shopping_preview
    get "/api/menus/#{@menu.id}/shopping_preview"
    assert_response :ok
    response.parsed_body.fetch("data")
  end
end
