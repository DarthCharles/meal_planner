require "test_helper"
require "minitest/mock"

class ShoppingListsControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  setup do
    @menu = create_menu(Date.new(2026, 12, 7), people_count: 2)
    @meal = create_meal("Lunch", :lunch, servings: 2)
    schedule_meal(@menu, @meal, weekday: :monday, meal_type: :lunch)
    @path = "/api/menus/#{@menu.id}/shopping_list"
  end

  test "starting, reading, and refreshing a list use a constant number of queries as items grow" do
    add_recipe_row(@meal, "Rice", 100)
    get "/api/me"
    assert_response :ok
    one_item = count_selects { post @path }
    assert_response :created
    assert_equal 1, response.parsed_body.dig("data", "items").size
    one_read = count_selects { get @path }
    @meal.meal_ingredients.sole.update!(quantity: 200)
    one_refresh = count_selects { post "#{@path}/refresh" }
    assert_equal 2, data.fetch("version")

    larger_menu = create_menu(@menu.week_start + 7)
    schedule_meal(larger_menu, @meal, weekday: :monday, meal_type: :lunch)
    8.times { |index| add_recipe_row(@meal, "Ingredient #{index}", 50) }
    larger_list = count_selects { post "/api/menus/#{larger_menu.id}/shopping_list" }

    assert_response :created
    assert_equal 9, response.parsed_body.dig("data", "items").size
    assert_equal one_item, larger_list
    assert_equal one_read, count_selects { get "/api/menus/#{larger_menu.id}/shopping_list" }
    assert_equal 9, data.fetch("items").size
    MealIngredient.where(meal: @meal).find_each { |row| row.update!(quantity: 300) }
    assert_equal one_refresh, count_selects { post "/api/menus/#{larger_menu.id}/shopping_list/refresh" }
    assert_equal 2, data.fetch("version")
  end

  test "access distinguishes missing menus, menus before start, and saved empty lists" do
    get @path
    assert_response :ok
    assert_equal "no-store", response.headers.fetch("Cache-Control")
    assert_nil response.parsed_body.fetch("data")

    missing = SecureRandom.uuid_v7
    get "/api/menus/#{missing}/shopping_list"
    assert_equal({ "error" => { "code" => "menu_not_found" } }, response.parsed_body)
    assert_response :not_found

    post "/api/menus/#{missing}/shopping_list"
    assert_error(:not_found, "menu_not_found")

    patch "#{@path}/items/#{SecureRandom.uuid_v7}", params: { checked: true }, as: :json
    assert_error(:not_found, "shopping_list_not_found")

    saved = start_list
    assert_empty saved.fetch("items")
    assert_equal [1, false, [{ "id" => @meal.id, "name" => "Lunch" }]],
      saved.values_at("version", "stale", "meals_without_ingredients")
    get @path
    assert_equal saved, data
  end

  test "starts once with the calculator lines and keeps them, reading stale, through later edits" do
    tuna = create_listed_ingredient("Tuna", name_es: "Atún", shopping_category: "pantry")
    create_buying(tuna, buy_by: "package", package_name: "can", package_size: 140, package_size_unit: "g",
      brand: "Dolores")
    tuna_row = add_recipe_row(@meal, tuna, 280)
    oil = create_ingredient("Oil", shopping_category: "pantry")
    add_recipe_row(@meal, oil, 50, :ml)
    add_recipe_row(@meal, oil, 10, :g)

    get "/api/menus/#{@menu.id}/shopping_preview"
    live = data
    assert_equal({ "ingredient_id" => tuna.id, "name_es" => "Atún", "name_en" => "Tuna",
      "shopping_category" => "pantry", "quantity" => "2", "unit" => "package", "package_name" => "can",
      "brand" => "Dolores", "approximate" => false, "meal_ids" => [@meal.id] }, live.fetch("items").last)
    saved = start_list
    assert_equal live.slice("menu_id", "week_start", "week_end", "people_count", "categories", "meals_without_ingredients"),
      saved.except("id", "items", "version", "stale")
    assert_equal live.fetch("items"), saved.fetch("items").map { |item| item.slice(*live.dig("items", 0).keys) }
    oil_item, tuna_item = saved.fetch("items")
    assert_equal %w[checked_at checked_quantity checked_unit id in_menu],
      (tuna_item.keys - live.dig("items", 0).keys).sort
    assert_equal [oil.id, "60", "g", nil, true, true, nil],
      oil_item.values_at("ingredient_id", "quantity", "unit", "brand", "approximate", "in_menu", "checked_at")
    assert_equal ShoppingListCalculator.new(household: household, menu_id: @menu.id).digest, ShoppingList.find(saved["id"]).source_digest

    @menu.update!(people_count: 4)
    tuna_row.update!(quantity: 140)
    assert_no_difference ["ShoppingList.count", "ShoppingListItem.count"] do
      post @path
      assert_response :ok
      assert_equal saved.merge("stale" => true), data
    end
  end

  test "a renamed ingredient changes the tag and the name without making the list stale" do
    eggs = add_purchase
    post @path

    household.with_write_lock do
      eggs.update!(name: "Brown eggs")
      ShoppingListService.new.ingredient_changed(household: household, ingredient_id: eggs.id)
    end

    get @path, headers: { "If-None-Match" => %("1") }
    assert_response :ok
    assert_equal %("2"), response.headers.fetch("ETag")
    assert_equal [false, "Brown eggs"], [data.fetch("stale"), data.fetch("items").sole.fetch("name_es")]
  end

  test "reads answer 304 to a matching If-None-Match, and the tag changes when the list goes stale" do
    eggs = add_purchase
    post @path
    assert_equal %("1"), response.headers.fetch("ETag")

    get @path, headers: { "If-None-Match" => %("1") }
    assert_response :not_modified
    assert_equal "no-store", response.headers["Cache-Control"]
    assert_empty response.body
    assert_equal %("1"), response.headers.fetch("ETag")
    get @path, headers: { "If-None-Match" => %(W/"1", "0") }
    assert_response :not_modified

    @meal.meal_ingredients.find_by!(ingredient: eggs).update!(quantity: 12)
    get @path, headers: { "If-None-Match" => %("1") }
    assert_response :ok
    assert_equal %("1-stale"), response.headers.fetch("ETag")
    assert data.fetch("stale")
  end

  test "refresh brings a stale list up to date and needs a started list" do
    post "#{@path}/refresh"
    assert_error(:not_found, "shopping_list_not_found")

    eggs = add_purchase
    item_id = start_list.fetch("items").sole.fetch("id")
    @meal.meal_ingredients.find_by!(ingredient: eggs).update!(quantity: 12)

    post "#{@path}/refresh"
    assert_response :ok
    assert_equal [2, false, %("2")], [data.fetch("version"), data.fetch("stale"), response.headers.fetch("ETag")]
    assert_equal [item_id, "12"], data.fetch("items").sole.values_at("id", "quantity")

    post "#{@path}/refresh"
    assert_equal 2, data.fetch("version")
  end

  test "sets and clears checks, records the amount bought, and counts versions" do
    add_purchase
    item_id = start_list.fetch("items").sole.fetch("id")
    item_path = "#{@path}/items/#{item_id}"
    item = ShoppingListItem.find(item_id)

    travel_to Time.utc(2026, 12, 7, 12) do
      patch item_path, params: { checked: true }, as: :json
      assert_response :ok
      assert_equal 2, data.fetch("version")
      checked = data.fetch("item")
      assert_equal [item_id, Time.current, "6", "piece"],
        [checked["id"], Time.iso8601(checked["checked_at"]), checked["checked_quantity"], checked["checked_unit"]]
    end
    item.reload
    checked_at, updated_at = item.checked_at, item.updated_at
    assert_equal 2, item.shopping_list.version

    travel_to Time.utc(2026, 12, 7, 13) do
      patch item_path, params: { checked: true }, as: :json
      assert_response :ok
      assert_equal [checked_at, 2], [Time.iso8601(data.dig("item", "checked_at")), data.fetch("version")]
      assert_equal updated_at, item.reload.updated_at
      assert_equal 2, item.shopping_list.reload.version

      patch item_path, params: { checked: false }, as: :json
      assert_response :ok
      assert_equal [nil, nil, nil], data.fetch("item").values_at("checked_at", "checked_quantity", "checked_unit")
      assert_equal 3, item.shopping_list.reload.version
    end
  end

  test "scopes writes and accepts checked only as a JSON boolean in the body" do
    add_purchase
    item_id = start_list.fetch("items").sole.fetch("id")
    other_menu = create_menu(Date.new(2026, 12, 14))
    post "/api/menus/#{other_menu.id}/shopping_list"
    assert_response :created

    patch "/api/menus/#{other_menu.id}/shopping_list/items/#{item_id}", params: { checked: true }, as: :json
    assert_error(:not_found, "shopping_list_item_not_found")

    item_path = "#{@path}/items/#{item_id}"
    [{}, { checked: "true" }, { checked: 1 }, { checked: nil }, { checked: [true] }].each do |body|
      patch "#{item_path}?checked=true", params: body, as: :json
      assert_equal({ "error" => { "code" => "validation_failed", "fields" => { "checked" => [{ "code" => "inclusion" }] } } },
        response.parsed_body, body.inspect)
      assert_response :unprocessable_content
    end
    assert_nil ShoppingListItem.find(item_id).checked_at
  end

  test "malformed JSON propagates the Rails bad request error" do
    # The test environment exposes the exception Rails maps to HTTP 400.
    assert_raises(ActionDispatch::Http::Parameters::ParseError) do
      patch "#{@path}/items/#{SecureRandom.uuid_v7}", params: +'{"checked":', headers: { "Content-Type" => "application/json" }
    end
  end

  test "path IDs must be whole UUIDs" do
    ["#{@menu.id}junk", "1", @menu.id.upcase + "0"].each do |id|
      get "/api/menus/#{id}/shopping_list"
      assert_error(:not_found, "menu_not_found")
      post "/api/menus/#{id}/shopping_list"
      assert_response :not_found
      post "/api/menus/#{id}/shopping_list/refresh"
      assert_response :not_found
    end
    assert_nil @menu.reload.shopping_list

    add_purchase
    item_id = start_list.fetch("items").sole.fetch("id")
    patch "#{@path}/items/#{item_id}junk", params: { checked: true }, as: :json
    assert_error(:not_found, "shopping_list_item_not_found")
    assert_nil ShoppingListItem.find(item_id).checked_at
  end

  test "a database lock timeout returns database_busy without retrying" do
    attempts = 0
    busy_transaction = lambda do |**|
      attempts += 1
      raise ActiveRecord::LockWaitTimeout
    end

    Household.stub(:transaction, busy_transaction) { post @path }

    assert_equal({ "error" => { "code" => "database_busy" } }, response.parsed_body)
    assert_response :service_unavailable
    assert_equal 1, attempts
    assert_nil @menu.reload.shopping_list
  end

  private

  def data
    response.parsed_body.fetch("data")
  end

  def start_list
    post @path
    assert_response :created
    data
  end

  def add_purchase
    eggs = create_ingredient("Eggs", shopping_category: "dairy_eggs")
    create_buying(eggs, buy_by: "piece")
    add_recipe_row(@meal, eggs, 6, :piece)
    eggs
  end
end
