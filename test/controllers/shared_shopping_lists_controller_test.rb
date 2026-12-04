require "test_helper"
require "minitest/mock"

class SharedShoppingListsControllerTest < ActionDispatch::IntegrationTest
  setup do
    @menu = Menu.create!(from: Time.utc(2026, 12, 7), to: Time.utc(2026, 12, 13, 23, 59, 59), people_count: 2)
    day = @menu.days.create!(weekday: Weekday.find_or_create_by!(name: "monday"))
    @meal = Meal.create!(name: "Lunch", description: "Recipe", servings: 2)
    day.daily_meals.create!(meal: @meal)
    @path = "/menus/#{@menu.id}/shared_shopping_list"
  end

  test "access distinguishes missing menus, menus before start, and saved empty lists" do
    get @path
    assert_response :ok
    assert_equal "no-store", response.headers.fetch("Cache-Control")
    assert_nil response.parsed_body.fetch("data")

    get "/menus/0/shared_shopping_list", headers: { "Accept-Language" => "es" }
    assert_response :not_found
    assert_equal "no-store", response.headers.fetch("Cache-Control")
    assert_equal({
      "code" => "shopping_menu_not_found", "errors" => "Este menú ya no está disponible."
    }, response.parsed_body)

    post "/menus/0/shared_shopping_list"
    assert_response :not_found
    assert_equal "shopping_menu_not_found", response.parsed_body.fetch("code")

    patch "#{@path}/items/1", params: { checked: true }, as: :json
    assert_response :not_found
    assert_equal "shopping_list_not_found", response.parsed_body.fetch("code")

    saved = start_list
    assert_empty saved.fetch("items")
    assert_equal [{ "id" => @meal.id, "name" => @meal.name }], saved.fetch("meals_without_ingredients")
    get @path
    assert_response :ok
    assert_equal saved, data
  end

  test "starts once and preserves the live purchase snapshot through edits and ingredient deletion" do
    tuna = Ingredient.create!(name: "Tuna", shopping_category: "pantry")
    g = unit("g")
    tuna.create_shopping_profile!(mode: "package", shopping_unit: unit("can"), package_quantity: 140, package_unit: g)
    tuna_row = @meal.meal_ingredients.create!(ingredient: tuna, unit: g, quantity: 280)
    oil = Ingredient.create!(name: "Oil", shopping_category: "pantry")
    @meal.meal_ingredients.create!(ingredient: oil, unit: unit("ml"), quantity: 50)
    @meal.meal_ingredients.create!(ingredient: oil, unit: g, quantity: 10)

    get "/menus/#{@menu.id}/shopping_list"
    assert_response :ok
    live = data
    saved = start_list
    assert_equal live.slice("menu_id", "from", "to", "people_count", "categories", "meals_without_ingredients"),
      saved.except("id", "items")
    assert_equal [oil.id, tuna.id], saved.fetch("items").pluck("ingredient_id")
    assert_equal live.fetch("items").map { |item| item.slice(*ShoppingListItem::PURCHASE_FIELDS.map(&:to_s)) },
      saved.fetch("items").map { |item| item.except("id", "checked_at") }
    oil_item, tuna_item = saved.fetch("items")
    assert_equal [nil, nil, nil], oil_item.values_at("quantity", "unit", "checked_at")
    assert_equal ["2", "can", "140.0", "g"],
      tuna_item.values_at("quantity", "unit") + tuna_item.fetch("presentation").values_at("package_quantity", "package_unit")

    @menu.update!(people_count: 4)
    tuna_row.update!(quantity: 140)
    tuna.update!(name: "Renamed tuna", shopping_category: "frozen")
    get "/menus/#{@menu.id}/shopping_list"
    assert_equal 4, data.fetch("people_count")
    assert_includes data.fetch("items").pluck("name"), "Renamed tuna"
    tuna_row.destroy!
    tuna.destroy!

    assert_no_difference ["ShoppingList.count", "ShoppingListItem.count"] do
      post @path
      assert_response :ok
      assert_equal saved, data
    end
    get @path
    assert_response :ok
    assert_equal saved, data
  end

  test "sets and clears checks without rewriting timestamps on repeated requests" do
    add_purchase
    item_id = start_list.fetch("items").sole.fetch("id")
    item_path = "#{@path}/items/#{item_id}"
    item = ShoppingListItem.find(item_id)

    travel_to Time.utc(2026, 12, 7, 12) do
      patch item_path, params: { checked: true }, as: :json
      assert_response :ok
      assert_equal Time.current, Time.iso8601(data.fetch("checked_at"))
      assert_equal 0, Time.iso8601(data.fetch("checked_at")).utc_offset
    end
    item.reload
    checked_at = item.checked_at
    updated_at = item.updated_at

    travel_to Time.utc(2026, 12, 7, 13) do
      patch item_path, params: { checked: true }, as: :json
      assert_response :ok
      assert_equal checked_at, Time.iso8601(data.fetch("checked_at"))
      assert_equal updated_at, item.reload.updated_at

      get @path
      assert_equal checked_at, Time.iso8601(data.fetch("items").sole.fetch("checked_at"))

      patch item_path, params: { checked: false }, as: :json
      assert_response :ok
      assert_nil data.fetch("checked_at")
      assert_nil item.reload.checked_at
    end
  end

  test "scopes writes and accepts checked only as a JSON boolean in the body" do
    add_purchase
    item_id = start_list.fetch("items").sole.fetch("id")
    other_menu = Menu.create!(from: @menu.from + 1.week, to: @menu.to + 1.week)
    post "/menus/#{other_menu.id}/shared_shopping_list"
    assert_response :created

    patch "/menus/#{other_menu.id}/shared_shopping_list/items/#{item_id}", params: { checked: true }, as: :json
    assert_response :not_found
    assert_equal "shopping_item_not_found", response.parsed_body.fetch("code")

    patch "/menus/0/shared_shopping_list/items/#{item_id}", params: { checked: true }, as: :json
    assert_response :not_found
    assert_equal "shopping_menu_not_found", response.parsed_body.fetch("code")

    item_path = "#{@path}/items/#{item_id}"
    [{}, { checked: "true" }, { checked: 1 }, { checked: nil }, { checked: [true] }].each do |body|
      patch "#{item_path}?checked=true", params: body, as: :json
      assert_response :unprocessable_entity
      assert_equal({
        "code" => "invalid_shopping_check", "errors" => { "checked" => ["Select checked or unchecked."] }
      }, response.parsed_body)
    end
    assert_nil ShoppingListItem.find(item_id).checked_at
  end

  test "malformed JSON propagates the Rails bad request error" do
    # The test environment exposes the exception Rails maps to HTTP 400.
    assert_raises(ActionDispatch::Http::Parameters::ParseError) do
      patch "#{@path}/items/1", params: +'{"checked":', headers: { "Content-Type" => "application/json" }
    end
  end

  test "malformed path IDs cannot address records by their numeric prefix" do
    bad_menu_path = "/menus/#{@menu.id}junk/shared_shopping_list"
    get bad_menu_path
    assert_response :not_found
    assert_equal "shopping_menu_not_found", response.parsed_body.fetch("code")

    post bad_menu_path
    assert_response :not_found
    assert_equal "shopping_menu_not_found", response.parsed_body.fetch("code")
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
    assert_equal({
      "code" => "shopping_list_busy", "errors" => "The shopping list is busy. Try again."
    }, response.parsed_body)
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
    eggs = Ingredient.create!(name: "Eggs", shopping_category: "dairy_eggs")
    @meal.meal_ingredients.create!(ingredient: eggs, unit: unit("piece"), quantity: 6)
  end

  def unit(code)
    Unit.find_or_create_by!(code: code, name: Unit::DEFAULTS.fetch(code))
  end
end
