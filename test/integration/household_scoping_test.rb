require "test_helper"

class HouseholdScopingTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests

  setup do
    @other = create_household(name: "Other household", people_count: 5)
    create_authenticated_member(household: @other, subject: "social|other-owner")
    create_authenticated_member(household: @other, subject: "social|other", role: "member")
    @other_headers = auth_headers({ "sub" => "social|other",
      "#{AuthenticatedRequests::NAMESPACE}/email" => "other@example.test" })
    @foreign_meal = create_meal("Soup", :lunch, household: @other)
    @foreign_ingredient = create_ingredient("Onion", household: @other)
    @foreign_menu = create_menu(household: @other)
    @foreign_slot = schedule_meal(@foreign_menu, @foreign_meal, weekday: :monday, meal_type: :lunch)
  end

  test "every route denies a valid token without a user and creates no user" do
    headers = auth_headers({ "sub" => "social|unassigned" })
    assert_no_difference "User.count" do
      assert_all_routes_require_account(headers: headers)
    end
    assert_not User.exists?(issuer: AuthenticatedRequests::ISSUER, subject: "social|unassigned")
  end

  test "every route denies a user without a membership" do
    user = @authenticated_membership.user
    @authenticated_membership.destroy!
    assert_no_changes -> { user.reload.attributes } do
      assert_all_routes_require_account
    end
  end

  %i[user membership household].each do |record|
    test "every route denies a soft-deleted #{record}" do
      user = @authenticated_membership.user
      { user: user, membership: @authenticated_membership, household: household }.fetch(record)
        .update!(deleted_at: Time.current)

      assert_no_changes -> { user.reload.attributes } do
        assert_all_routes_require_account
      end
    end
  end

  test "the account gate runs before shopping list lookups and ETag comparisons" do
    path = "/menus/#{create_menu.id}/shopping_list"
    post path
    assert_response :created
    etag = response.headers.fetch("ETag")
    @authenticated_membership.update!(deleted_at: Time.current)

    get path, headers: { "If-None-Match" => etag }
    assert_response :forbidden
    assert_equal({ "error" => { "code" => "account_required" } }, response.parsed_body)
    assert_nil response.headers["ETag"]
  end

  test "me and the shared reference catalogs are available to a member" do
    get "/me", headers: @other_headers
    assert_response :ok
    assert_equal({ "id" => @other.id, "name" => @other.name, "role" => "member" },
      response.parsed_body.dig("data", "household"))
    %w[meal_types units shopping_categories].each do |catalog|
      get "/#{catalog}", headers: @other_headers
      assert_response :ok
      shared = response.parsed_body.fetch("data")
      get "/#{catalog}"
      assert_response :ok
      assert_equal shared, response.parsed_body.fetch("data")
    end
  end

  test "list and home queries see only their household, and settings writes are local" do
    %w[meals ingredients menus].each do |resource|
      get "/#{resource}"
      assert_response :ok
      assert_empty response.parsed_body.fetch("data")
      get "/#{resource}", headers: @other_headers
      assert_response :ok
      assert_equal 1, response.parsed_body.fetch("data").size
    end

    get "/home?date=#{@foreign_menu.week_start}"
    assert_response :ok
    home = response.parsed_body.fetch("data")
    assert_nil home.fetch("current_menu")
    assert_equal [false, false], home.values_at("has_meals", "has_menus")

    patch "/settings", params: { default_people_count: 2 }, as: :json
    assert_response :ok
    assert_equal 2, household.setting.reload.default_people_count
    get "/settings", headers: @other_headers
    assert_response :ok
    assert_equal 5, response.parsed_body.dig("data", "default_people_count")
  end

  test "identical names and weeks coexist and generation uses only local candidates" do
    post "/ingredients", params: { name: "ÓNION" }, as: :json
    assert_response :created
    assert_equal 2, Ingredient.where(normalized_name_es: "onion").count

    post "/meals", params: meal_document, as: :json
    assert_response :created
    assert_equal 2, Meal.where(normalized_name: "soup").count

    create_generation_pool(breakfast: 1, lunch: 0, dinner: 1)
    week = MenuGenerationService.next_week.start
    @foreign_menu.update!(week_start: week)

    post "/menus", params: { week_start: week.iso8601 }, as: :json
    assert_response :created
    menu = household.menus.sole
    assert_equal 2, Menu.where(week_start: week).count
    assert_equal household.meals.ids.sort, menu.slots.distinct.pluck(:meal_id).sort
  end

  test "foreign meals, ingredients, and menus cannot be read or written" do
    meal = "/meals/#{@foreign_meal.id}"
    ingredient = "/ingredients/#{@foreign_ingredient.id}"
    menu = "/menus/#{@foreign_menu.id}"
    foreign_request(:get, meal, :meal)
    foreign_request(:put, meal, :meal, meal_document)
    foreign_request(:delete, meal, :meal)
    foreign_request(:patch, ingredient, :ingredient, { name: "Changed" })
    foreign_request(:put, "#{ingredient}/buying", :ingredient, { buy_by: "piece" })
    foreign_request(:delete, ingredient, :ingredient)
    foreign_request(:get, menu, :menu)
    foreign_request(:patch, menu, :menu, { people_count: 8 })
    foreign_request(:post, "#{menu}/regenerate", :menu, { date: @foreign_menu.week_start.iso8601 })
    foreign_request(:get, "#{menu}/shopping_preview", :menu)
    assert_equal ["Soup", nil], @foreign_meal.reload.values_at(:name, :archived_at)
    assert_equal "Onion", @foreign_ingredient.reload.name
    assert_empty @other.household_ingredients
    assert_equal 1, @foreign_menu.reload.people_count
  end

  test "a recipe row with another household's addition fails without any writes" do
    own_meal = create_meal("Stew", :lunch)
    document = meal_document.merge(ingredients: [{ ingredient_id: @foreign_ingredient.id, unit: "g", quantity: 5 }])

    assert_no_difference %w[Meal.count MealIngredient.count Ingredient.count] do
      post "/meals", params: document, as: :json
      assert_field_error("ingredients[0].ingredient_id", "not_found")
      put "/meals/#{own_meal.id}", params: document, as: :json
      assert_field_error("ingredients[0].ingredient_id", "not_found")
      assert_equal "Stew", own_meal.reload.name
    end

    # A typed name never finds another household's addition.
    post "/meals", params: meal_document.merge(ingredients: [{ name: "Onion", unit: "g", quantity: 5 }]), as: :json
    assert_response :created
    assert_not_equal @foreign_ingredient.id, response.parsed_body.dig("data", "ingredients", 0, "ingredient_id")
  end

  test "households sharing a listed ingredient keep their own answers, meals, and lists" do
    rice = create_listed_ingredient("Rice", grams_per_cup: 185)
    foreign_menu_path = "/menus/#{@foreign_menu.id}/shopping_list"
    add_recipe_row(@foreign_meal, rice, 1, "cup")
    menu = create_menu
    own_meal = create_meal("Rice bowl", :lunch)
    add_recipe_row(own_meal, rice, 300)
    schedule_meal(menu, own_meal, weekday: :monday, meal_type: :lunch)
    own_menu_path = "/menus/#{menu.id}/shopping_list"

    put "/ingredients/#{rice.id}/buying", headers: @other_headers, as: :json,
      params: { buy_by: "package", package_name: "bag", package_size: 1, package_size_unit: "kg", brand: "Verde Valle" }
    assert_response :ok
    post foreign_menu_path, headers: @other_headers
    assert_response :created
    post own_menu_path
    assert_response :created
    assert_equal ["300", "g", nil], response.parsed_body.dig("data", "items", 0).values_at("quantity", "unit", "brand")

    mine = listed_entry(rice)
    assert_nil mine.dig("buying", "buy_by")
    assert_equal [["g"], [own_meal.id]], [mine["recipe_units"], mine["meals"].pluck("id")]
    theirs = listed_entry(rice, headers: @other_headers)
    assert_equal ["package", "Verde Valle"], theirs["buying"].values_at("buy_by", "brand")
    assert_equal [["cup"], [@foreign_meal.id]], [theirs["recipe_units"], theirs["meals"].pluck("id")]

    put "/ingredients/#{rice.id}/buying", params: { buy_by: "weight", brand: "SOS" }, as: :json
    assert_response :ok
    assert_equal ["package", "Verde Valle"], listed_entry(rice, headers: @other_headers)["buying"].values_at("buy_by", "brand")
    get foreign_menu_path, headers: @other_headers
    assert_equal [1, false], response.parsed_body.fetch("data").values_at("version", "stale")
    assert_equal ["1", "package", "Verde Valle"],
      response.parsed_body.dig("data", "items", 0).values_at("quantity", "unit", "brand")

    foreign_request(:patch, "/ingredients/#{rice.id}", :ingredient, { name: "Changed" })
    foreign_request(:delete, "/ingredients/#{rice.id}", :ingredient)
    assert_equal "Rice", rice.reload.name_en
  end

  test "slot options, edits and swaps cannot reference another household" do
    menu = create_menu
    lunch = create_meal("Lunch", :lunch)
    slot = schedule_meal(menu, lunch, weekday: :monday, meal_type: :lunch)
    second_meal = create_meal("Salad", :lunch)
    second = schedule_meal(menu, second_meal, weekday: :tuesday, meal_type: :lunch)
    own_path = "/menus/#{menu.id}"
    foreign_path = "/menus/#{@foreign_menu.id}"
    replacement = { expected_meal_id: lunch.id, meal_id: @foreign_meal.id }
    swap = { a: { slot_id: slot.id, expected_meal_id: lunch.id },
      b: { slot_id: second.id, expected_meal_id: @foreign_meal.id } }

    get "#{own_path}/slots/#{slot.id}/options"
    assert_response :ok
    assert_empty response.parsed_body.dig("data", "replacements")
    foreign_request(:get, "#{foreign_path}/slots/#{@foreign_slot.id}/options", :menu)
    foreign_request(:get, "#{own_path}/slots/#{@foreign_slot.id}/options", :slot)
    foreign_request(:patch, "#{foreign_path}/slots/#{@foreign_slot.id}", :menu, replacement)
    patch "#{own_path}/slots/#{slot.id}", params: replacement, as: :json
    assert_field_error("meal_id", "not_found")
    patch "#{own_path}/slots/#{slot.id}",
      params: { expected_meal_id: @foreign_meal.id, meal_id: lunch.id }, as: :json
    assert_equal({ "slot_id" => slot.id, "meal_id" => lunch.id },
      assert_error(:conflict, "stale_slot").fetch("details"))
    foreign_request(:post, "#{foreign_path}/swaps", :menu, swap)
    foreign_request(:post, "#{own_path}/swaps", :slot, swap.merge(b: { slot_id: @foreign_slot.id }))
    post "#{own_path}/swaps", params: swap, as: :json
    assert_equal({ "slot_id" => second.id, "meal_id" => second.meal_id },
      assert_error(:conflict, "stale_slot").fetch("details"))
    assert_equal lunch.id, slot.reload.meal_id
    assert_equal second_meal.id, second.reload.meal_id
  end

  test "shopping list reads and checklist writes are scoped before the ETag is compared" do
    add_recipe_row(@foreign_meal, @foreign_ingredient, 5)
    path = "/menus/#{@foreign_menu.id}/shopping_list"
    post path, headers: @other_headers
    assert_response :created
    item_id = response.parsed_body.dig("data", "items", 0, "id")
    etag = response.headers.fetch("ETag")
    get path, headers: @other_headers.merge("If-None-Match" => etag)
    assert_response :not_modified

    foreign_request(:get, path, :menu, nil, headers: { "If-None-Match" => etag })
    assert_nil response.headers["ETag"]
    foreign_request(:post, path, :menu)
    foreign_request(:post, "#{path}/refresh", :menu)
    foreign_request(:patch, "#{path}/items/#{item_id}", :menu, { checked: true })
    menu = create_menu
    own_path = "/menus/#{menu.id}/shopping_list"
    post own_path
    assert_response :created
    foreign_request(:patch, "#{own_path}/items/#{item_id}", :shopping_list_item, { checked: true })
    assert_nil ShoppingListItem.find(item_id).checked_at
    assert_equal 1, @foreign_menu.shopping_list.version
  end

  private

  def assert_all_routes_require_account(headers: {})
    Rails.application.routes.routes.each do |route|
      controller = route.defaults[:controller]
      next if route.internal || controller.nil? || controller.start_with?("rails/")

      path = route.path.spec.to_s.delete_suffix("(.:format)").gsub(/:\w+/, SecureRandom.uuid_v7)
      process route.verb.downcase.to_sym, path, headers: headers
      assert_equal 403, response.status, "#{route.verb} #{path}"
      assert_equal({ "error" => { "code" => "account_required" } }, response.parsed_body)
      assert_equal "no-store", response.headers["Cache-Control"]
    end
  end

  def meal_document = { name: "Soup", servings: 1, meal_types: ["lunch"] }

  def listed_entry(ingredient, headers: {})
    get "/ingredients", headers: headers
    assert_response :ok
    response.parsed_body.fetch("data").find { |entry| entry["id"] == ingredient.id }
  end

  def foreign_request(method, path, resource, body = nil, headers: {})
    process method, path, params: body, headers: headers, as: :json
    assert_response :not_found
    assert_equal "#{resource}_not_found", response.parsed_body.dig("error", "code"), path
  end
end
