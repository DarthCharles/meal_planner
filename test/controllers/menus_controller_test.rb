# frozen_string_literal: true

require "test_helper"

class MenusControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  test "creating a menu returns 422 when a meal type has no meals" do
    create_generation_pool(dinner: 0)
    travel_to Time.utc(2026, 11, 15, 12) do
      post "/api/menus", params: { week_start: "2026-11-16" }, as: :json
    end
    assert_equal({ "error" => { "code" => "insufficient_meals", "details" => { "meal_types" => ["dinner"], "available" => 0 } } },
      response.parsed_body)
    assert_response :unprocessable_content
  end

  test "only the documented menu, meal, and ingredient routes exist" do
    menu = create_menu
    meal = create_meal("Soup", :lunch)
    ingredient = create_ingredient("Salt")
    [
      [:post, "/api/menus/generate"], [:put, "/api/menus/#{menu.id}"], [:delete, "/api/menus/#{menu.id}"], [:post, "/days"],
      [:patch, "/api/meals/#{meal.id}"], [:put, "/api/ingredients/#{ingredient.id}"], [:put, "/api/settings"],
      [:patch, "/api/menus/#{menu.id}/meal_assignments"],
      [:get, "/api/menus/#{menu.id}/meal_assignments/#{menu.id}/replacement_candidates"],
      [:post, "/api/menus/#{menu.id}/meal_assignments/#{menu.id}/replace_with_unused_meal"],
      [:get, "/api/menus/#{menu.id}/shared_shopping_list"], [:post, "/api/menus/#{menu.id}/shared_shopping_list"]
    ].each do |verb, path|
      assert_raises(ActionController::RoutingError, "#{verb} #{path}") { public_send(verb, path, as: :json) }
    end
    assert Menu.exists?(menu.id)
  end

  test "creates the requested week with the household's people count, once" do
    create_generation_pool
    household.setting.update!(default_people_count: 3)

    travel_to Time.utc(2026, 11, 15, 12) do # Sunday
      post "/api/menus", params: { week_start: "2026-11-16" }, as: :json
      assert_response :created
      created = response.parsed_body.fetch("data")
      assert_equal ["2026-11-16", "2026-11-22", 3], created.values_at("week_start", "week_end", "people_count")
      assert_equal Weekday::NAMES, created.fetch("days").pluck("weekday")
      assert_equal "2026-11-22", created.dig("days", 6, "date")
      assert_equal MealType::CODES, created.dig("days", 0, "slots").pluck("meal_type")

      assert_no_difference "Menu.count" do
        post "/api/menus", params: { week_start: "2026-11-16", people_count: 2 }, as: :json
      end
      assert_equal({ "code" => "menu_exists", "details" => { "menu_id" => created["id"] } }, assert_error(:conflict, "menu_exists"))

      post "/api/menus", params: { week_start: "2026-11-23", people_count: 2 }, as: :json
      assert_response :created
      assert_equal 2, response.parsed_body.dig("data", "people_count")
    end
  end

  test "creation rejects a missing, malformed, non-Monday, or past week_start" do
    create_generation_pool
    travel_to Time.utc(2026, 11, 15, 12) do
      { nil => "invalid", "2026-11-31" => "invalid", "16/11/2026" => "invalid", "2026-11-18" => "not_monday",
        "2026-11-02" => "too_early" }.each do |week_start, code|
        assert_no_difference "Menu.count" do
          post "/api/menus", params: { week_start: week_start }, as: :json
        end
        assert_field_error("week_start", code, week_start.inspect)
      end
      [0, 1.5, nil, [], {}, 2**63].each do |invalid|
        post "/api/menus", params: { week_start: "2026-11-16", people_count: invalid }, as: :json
        assert assert_error(:unprocessable_content, "validation_failed", invalid.inspect).dig("fields", "people_count").present?
      end
      assert_equal 0, Menu.count
    end
  end

  test "regeneration replans a menu in place and refuses past weeks" do
    create_generation_pool
    menu = create_menu(Date.new(2026, 11, 16), people_count: 2)
    slot = schedule_meal(menu, Meal.first, weekday: :monday, meal_type: Meal.first.meal_types.first)

    assert_no_difference "Menu.count" do
      post "/api/menus/#{menu.id}/regenerate", params: { date: "2026-11-22" }, as: :json
    end
    assert_response :ok
    data = response.parsed_body.fetch("data")
    assert_equal [menu.id, 2], data.values_at("id", "people_count")
    assert_equal 21, data.fetch("days").sum { |day| day.fetch("slots").size }
    assert_not MenuSlot.exists?(slot.id)

    post "/api/menus/#{menu.id}/regenerate", params: { date: "2026-11-23", people_count: 4 }, as: :json
    assert_error(:conflict, "menu_in_past")
    assert_equal 2, menu.reload.people_count
  end

  test "invalid regeneration input keeps the menu's slots" do
    create_generation_pool
    menu = create_menu(Date.new(2026, 11, 16), people_count: 2)
    slot = schedule_meal(menu, Meal.first, weekday: :monday, meal_type: Meal.first.meal_types.first)
    [{ date: "2026-11-31" }, {}].each do |body|
      post "/api/menus/#{menu.id}/regenerate", params: body, as: :json
      assert_field_error("date", "invalid", body.inspect)
    end
    [0, 1.5, nil, [], {}, 2**63].each do |invalid|
      assert_no_difference "MenuSlot.count" do
        post "/api/menus/#{menu.id}/regenerate", params: { date: "2026-11-16", people_count: invalid }, as: :json
      end
      assert assert_error(:unprocessable_content, "validation_failed", invalid.inspect).dig("fields", "people_count").present?,
        invalid.inspect
    end
    assert MenuSlot.exists?(slot.id)
  end

  test "people updates persist and accept only the people count" do
    menu = create_menu(Date.new(2026, 11, 16))
    patch "/api/menus/#{menu.id}", params: { people_count: 3, week_start: "2000-01-03" }, as: :json
    assert_response :ok
    assert_equal 3, response.parsed_body.dig("data", "people_count")
    assert_equal Date.new(2026, 11, 16), menu.reload.week_start
  end

  test "invalid people updates return field errors and keep the saved count" do
    menu = create_menu(people_count: 2)
    [0, -1, 101, 1.5, "2.5", "2people", nil, true, [], {}, 2**63].each do |invalid|
      patch "/api/menus/#{menu.id}", params: { people_count: invalid }, as: :json
      assert assert_error(:unprocessable_content, "validation_failed", invalid.inspect).dig("fields", "people_count").present?,
        invalid.inspect
      assert_equal 2, menu.reload.people_count
    end
  end

  test "home reads the week of the client date and the week after it, whatever the server clock says" do
    travel_to Time.utc(2026, 11, 23, 0, 30) do # Monday in UTC, still Sunday west of UTC
      current = create_menu(Date.new(2026, 11, 16))
      upcoming = create_menu(Date.new(2026, 11, 23))
      create_meal("Rice", :dinner)

      get "/api/home", params: { date: "2026-11-22" }
      assert_response :ok
      home = response.parsed_body.fetch("data")
      assert_equal({ "week_start" => "2026-11-16", "week_end" => "2026-11-22" }, home.fetch("current_week"))
      assert_equal current.id, home.dig("current_menu", "id")
      assert_equal({ "week_start" => "2026-11-23", "week_end" => "2026-11-29" }, home.fetch("next_week"))
      assert_equal upcoming.id, home.fetch("next_week_menu_id")
      assert_equal [true, true], home.values_at("has_menus", "has_meals")
    end
  end

  test "home rejects invalid dates and reports an empty library and history" do
    [{ date: "2026-02-30" }, { date: "22/11/2026" }, {}].each do |query|
      get "/api/home", params: query
      assert_field_error("date", "invalid", query.inspect)
    end

    create_meal("Archived", :dinner).archive!
    get "/api/home", params: { date: "2026-11-22" }
    assert_response :ok
    home = response.parsed_body.fetch("data")
    assert_equal [nil, nil, false, false], home.values_at("current_menu", "next_week_menu_id", "has_menus", "has_meals")
  end

  test "the menu list summarizes weeks newest first" do
    older = create_menu(Date.new(2026, 11, 16))
    newer = create_menu(Date.new(2026, 11, 23), people_count: 2)
    get "/api/menus"
    assert_response :ok
    assert_equal [
      { "id" => newer.id, "week_start" => "2026-11-23", "week_end" => "2026-11-29", "people_count" => 2 },
      { "id" => older.id, "week_start" => "2026-11-16", "week_end" => "2026-11-22", "people_count" => 1 }
    ], response.parsed_body.fetch("data")
  end

  test "menu reads group slots into dated days and flag slots outside preferences or tags" do
    menu = create_menu(Date.new(2026, 10, 26))
    oats = create_meal("Oatmeal", :breakfast, preferred_days: %i[friday])
    tacos = create_meal("Tacos", :dinner)
    breakfast = schedule_meal(menu, oats, weekday: :monday, meal_type: :breakfast)
    lunch = schedule_meal(menu, tacos, weekday: :monday, meal_type: :lunch)

    get "/api/menus/#{menu.id}", as: :json
    assert_response :ok
    data = response.parsed_body.fetch("data")
    assert_equal %w[created_at days id people_count week_end week_start], data.keys.sort
    assert_equal ["2026-10-26", "2026-11-01", 1, menu.created_at.utc.iso8601(3)],
      data.values_at("week_start", "week_end", "people_count", "created_at")
    assert_equal [["monday", "2026-10-26"], ["sunday", "2026-11-01"]],
      [data["days"].first, data["days"].last].map { |day| day.values_at("weekday", "date") }
    slots = data.dig("days", 0, "slots")
    assert_equal [
      [breakfast.id, "breakfast", true, false, oats.id],
      [lunch.id, "lunch", false, true, tacos.id]
    ], slots.map { |slot| [*slot.values_at("id", "meal_type", "outside_preferred_days", "meal_type_mismatch"), slot.dig("meal", "id")] }
    assert_equal %w[id meal meal_type meal_type_mismatch outside_preferred_days], slots.first.keys.sort
    assert_equal [], data.dig("days", 1, "slots")
  end

  test "home and the menu list batch their queries as history grows" do
    travel_to Time.utc(2026, 11, 16, 12)
    current = create_menu(Date.new(2026, 11, 16))
    first = create_meal("Breakfast", :breakfast, preferred_days: %i[monday])
    second = create_meal("Lunch", :lunch, servings: 2)
    rice = create_listed_ingredient("Rice", name_es: "Arroz")
    create_buying(rice, buy_by: "package", package_name: "bag", package_size: 1, package_size_unit: "kg")
    add_recipe_row(first, rice, 1, :package)
    schedule_meal(current, second, weekday: :monday, meal_type: :lunch)
    schedule_meal(current, first, weekday: :monday, meal_type: :breakfast)

    home_path = "/api/home?date=2026-11-16"
    get "/api/me"
    assert_response :ok
    home_before = count_selects { get home_path }
    assert_response :ok
    assert_operator home_before, :<=, 16
    home = response.parsed_body.fetch("data")
    slots = home.dig("current_menu", "days", 0, "slots")
    assert_equal [[first.id, "breakfast"], [second.id, "lunch"]], slots.map { |slot| [slot.dig("meal", "id"), slot["meal_type"]] }
    assert_equal ["monday"], slots.first.dig("meal", "preferred_days")
    assert_equal ["Arroz", "Rice", "bag"], slots.first.dig("meal", "ingredients", 0).values_at("name_es", "name_en", "package_name")
    index_before = count_selects { get "/api/menus" }

    12.times do |index|
      past = create_menu(current.week_start - (index + 1).weeks)
      schedule_meal(past, first, weekday: :monday, meal_type: :breakfast)
    end

    assert_equal home_before, count_selects { get home_path }
    assert_equal home, response.parsed_body.fetch("data")
    assert_equal index_before, count_selects { get "/api/menus" }
    assert_equal 13, response.parsed_body.fetch("data").size
  end

  test "menu reads and home run the same queries for one recipe row as for many" do
    menu = create_menu(Date.new(2026, 11, 16))
    meal = create_meal("Breakfast", :breakfast)
    add_packaged_row = lambda do |to, name|
      ingredient = create_listed_ingredient(name)
      create_buying(ingredient, buy_by: "package", package_name: "bag", package_size: 1, package_size_unit: "kg")
      add_recipe_row(to, ingredient, 1, :package)
    end
    add_packaged_row.call(meal, "Rice")
    schedule_meal(menu, meal, weekday: :monday, meal_type: :breakfast)
    paths = ["/api/menus/#{menu.id}", "/api/home?date=2026-11-16"]
    get "/api/me"
    one = paths.map { |path| count_selects { get path } }

    other = create_meal("Lunch", :lunch)
    %w[Beans Oats Salt].each { |name| add_packaged_row.call(other, name) }
    schedule_meal(menu, other, weekday: :tuesday, meal_type: :lunch)
    assert_equal one, paths.map { |path| count_selects { get path } }
  end

  test "the shopping preview uses live recipe data and the saved people count" do
    menu = create_menu(Date.new(2026, 11, 16), people_count: 4)
    meal = create_meal("Rice", :dinner, servings: 2)
    row = add_recipe_row(meal, "Rice", 100)
    schedule_meal(menu, meal, weekday: :monday)

    get "/api/menus/#{menu.id}/shopping_preview", as: :json
    assert_response :ok
    assert_equal({ "menu_id" => menu.id, "week_start" => "2026-11-16", "week_end" => "2026-11-22", "people_count" => 4,
      "categories" => ShoppingCategory.catalog.as_json,
      "items" => [{ "ingredient_id" => row.ingredient_id, "name_es" => "Rice", "name_en" => "Rice", "shopping_category" => "uncategorized",
        "quantity" => "200", "unit" => "g", "package_name" => nil, "brand" => nil, "approximate" => false, "meal_ids" => [meal.id] }],
      "meals_without_ingredients" => [] }, response.parsed_body.fetch("data"))

    row.update!(quantity: 150)
    row.ingredient.update!(name: "White rice", shopping_category: "pantry")
    patch "/api/menus/#{menu.id}", params: { people_count: 2 }, as: :json
    get "/api/menus/#{menu.id}/shopping_preview", as: :json
    assert_equal ["White rice", "pantry", "150"], response.parsed_body.dig("data", "items", 0).values_at("name_en", "shopping_category", "quantity")
  end

  test "missing menus return menu_not_found for shopping previews, updates, reads, and regeneration" do
    [SecureRandom.uuid_v7, "0"].each do |id|
      get "/api/menus/#{id}/shopping_preview", as: :json
      assert_equal({ "error" => { "code" => "menu_not_found" } }, response.parsed_body)
      patch "/api/menus/#{id}", params: { people_count: 2 }, as: :json
      assert_error(:not_found, "menu_not_found")
      get "/api/menus/#{id}", as: :json
      assert_error(:not_found, "menu_not_found")
      post "/api/menus/#{id}/regenerate", params: { date: "2026-11-16" }, as: :json
      assert_error(:not_found, "menu_not_found")
    end
  end
end
