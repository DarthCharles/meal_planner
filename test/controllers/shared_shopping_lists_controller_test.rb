require "test_helper"
require "minitest/mock"

class SharedShoppingListsControllerTest < ActionDispatch::IntegrationTest
  setup do
    @menu = create_menu(Date.new(2026, 12, 7), people_count: 2)
    @meal = create_meal("Lunch", :lunch, servings: 2)
    schedule_meal(@menu, @meal, weekday: :monday, meal_type: :lunch)
    @path = "/menus/#{@menu.id}/shared_shopping_list"
  end

  test "access distinguishes missing menus, menus before start, and saved empty lists" do
    get @path
    assert_response :ok
    assert_equal "no-store", response.headers.fetch("Cache-Control")
    assert_nil response.parsed_body.fetch("data")

    missing = SecureRandom.uuid_v7
    get "/menus/#{missing}/shared_shopping_list", headers: { "Accept-Language" => "es" }
    assert_response :not_found
    assert_equal({ "code" => "shopping_menu_not_found", "errors" => "Este menú ya no está disponible." }, response.parsed_body)

    post "/menus/#{missing}/shared_shopping_list"
    assert_response :not_found
    assert_equal "shopping_menu_not_found", response.parsed_body.fetch("code")

    patch "#{@path}/items/#{SecureRandom.uuid_v7}", params: { checked: true }, as: :json
    assert_response :not_found
    assert_equal "shopping_list_not_found", response.parsed_body.fetch("code")

    saved = start_list
    assert_empty saved.fetch("items")
    assert_equal [1, [{ "id" => @meal.id, "name" => "Lunch" }]], saved.values_at("version", "meals_without_ingredients")
    get @path
    assert_equal saved, data
  end

  test "starts once with the calculator lines and keeps them through later edits" do
    tuna = create_ingredient("Tuna", shopping_category: "pantry", buy_by: "package", package_name: "can",
      package_size: 140, package_size_unit: "g")
    tuna_row = add_recipe_row(@meal, tuna, 280)
    oil = create_ingredient("Oil", shopping_category: "pantry", buy_by: "volume")
    add_recipe_row(@meal, oil, 50, :ml)
    add_recipe_row(@meal, oil, 10, :g)

    get "/menus/#{@menu.id}/shopping_list"
    live = data
    saved = start_list
    assert_equal live.slice("menu_id", "week_start", "week_end", "people_count", "categories", "meals_without_ingredients"),
      saved.except("id", "items", "version")
    assert_equal live.fetch("items"), saved.fetch("items").map { |item| item.slice(*live.dig("items", 0).keys) }
    oil_item, tuna_item = saved.fetch("items")
    assert_equal [oil.id, "50", "ml", "partial", "grams_per_ml", [{ "quantity" => "10", "unit" => "g" }], true, nil],
      oil_item.values_at("ingredient_id", "quantity", "unit", "status", "missing_equivalence", "leftovers", "in_menu", "checked_at")
    assert_equal ["2", "package", "can"], tuna_item.values_at("quantity", "unit", "package_name")
    assert_equal ShoppingListCalculator.new(@menu).digest, ShoppingList.find(saved["id"]).source_digest

    @menu.update!(people_count: 4)
    tuna_row.update!(quantity: 140)
    tuna.update!(name: "Renamed tuna")
    assert_no_difference ["ShoppingList.count", "ShoppingListItem.count"] do
      post @path
      assert_response :ok
      assert_equal saved, data
    end
  end

  test "a deleted ingredient leaves a named item" do
    eggs = add_purchase
    item_id = start_list.fetch("items").sole.fetch("id")
    MealIngredient.where(ingredient: eggs).delete_all
    eggs.destroy!
    get @path
    assert_equal [item_id, nil, "Eggs"], data.fetch("items").sole.values_at("id", "ingredient_id", "name")
  end

  test "sets and clears checks, records the amount bought, and counts versions" do
    add_purchase
    item_id = start_list.fetch("items").sole.fetch("id")
    item_path = "#{@path}/items/#{item_id}"
    item = ShoppingListItem.find(item_id)

    travel_to Time.utc(2026, 12, 7, 12) do
      patch item_path, params: { checked: true }, as: :json
      assert_response :ok
      assert_equal [Time.current, "6", "piece"], [Time.iso8601(data["checked_at"]), data["checked_quantity"], data["checked_unit"]]
    end
    item.reload
    checked_at, updated_at = item.checked_at, item.updated_at
    assert_equal 2, item.shopping_list.version

    travel_to Time.utc(2026, 12, 7, 13) do
      patch item_path, params: { checked: true }, as: :json
      assert_response :ok
      assert_equal checked_at, Time.iso8601(data.fetch("checked_at"))
      assert_equal updated_at, item.reload.updated_at
      assert_equal 2, item.shopping_list.reload.version

      patch item_path, params: { checked: false }, as: :json
      assert_response :ok
      assert_equal [nil, nil, nil], data.values_at("checked_at", "checked_quantity", "checked_unit")
      assert_equal 3, item.shopping_list.reload.version
    end
  end

  test "scopes writes and accepts checked only as a JSON boolean in the body" do
    add_purchase
    item_id = start_list.fetch("items").sole.fetch("id")
    other_menu = create_menu(Date.new(2026, 12, 14))
    post "/menus/#{other_menu.id}/shared_shopping_list"
    assert_response :created

    patch "/menus/#{other_menu.id}/shared_shopping_list/items/#{item_id}", params: { checked: true }, as: :json
    assert_response :not_found
    assert_equal "shopping_item_not_found", response.parsed_body.fetch("code")

    item_path = "#{@path}/items/#{item_id}"
    [{}, { checked: "true" }, { checked: 1 }, { checked: nil }, { checked: [true] }].each do |body|
      patch "#{item_path}?checked=true", params: body, as: :json
      assert_response :unprocessable_content
      assert_equal({ "code" => "invalid_shopping_check", "errors" => { "checked" => ["Select checked or unchecked."] } },
        response.parsed_body)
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
      get "/menus/#{id}/shared_shopping_list"
      assert_response :not_found
      assert_equal "shopping_menu_not_found", response.parsed_body.fetch("code")
      post "/menus/#{id}/shared_shopping_list"
      assert_response :not_found
    end
    assert_nil @menu.reload.shopping_list

    add_purchase
    item_id = start_list.fetch("items").sole.fetch("id")
    patch "#{@path}/items/#{item_id}junk", params: { checked: true }, as: :json
    assert_response :not_found
    assert_equal "shopping_item_not_found", response.parsed_body.fetch("code")
    assert_nil ShoppingListItem.find(item_id).checked_at
  end

  test "persistent SQLite contention returns a retryable response after bounded attempts" do
    attempts = 0
    busy_transaction = lambda do |**|
      attempts += 1
      raise ActiveRecord::StatementInvalid.new("database is locked"), cause: SQLite3::BusyException.new
    end

    ShoppingList.stub(:transaction, busy_transaction) { post @path }

    assert_response :service_unavailable
    assert_equal({ "code" => "shopping_list_busy", "errors" => "The shopping list is busy. Try again." }, response.parsed_body)
    assert_equal 3, attempts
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
    eggs = create_ingredient("Eggs", shopping_category: "dairy_eggs", buy_by: "piece")
    add_recipe_row(@meal, eggs, 6, :piece)
    eggs
  end
end
