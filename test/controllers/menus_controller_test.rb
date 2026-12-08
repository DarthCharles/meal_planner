# frozen_string_literal: true

require "test_helper"

class MenusControllerTest < ActionDispatch::IntegrationTest
  test "generate returns 422 when a meal type has no meals" do
    create_generation_pool(dinner: 0)
    post "/menus/generate", as: :json
    assert_equal({ "error" => { "code" => "insufficient_meals", "details" => { "meal_types" => ["dinner"], "available" => 0 } } },
      response.parsed_body)
    assert_response :unprocessable_content
  end

  test "menus expose only the routed collection and member actions" do
    menu = create_menu
    assert_raises(ActionController::RoutingError) { post "/menus", as: :json }
    assert_raises(ActionController::RoutingError) { delete "/menus/#{menu.id}", as: :json }
    assert_raises(ActionController::RoutingError) { post "/days", as: :json }
    assert Menu.exists?(menu.id)
  end

  test "generation plans the following week with the household's people count, then replans it in place" do
    create_generation_pool
    HouseholdSetting.current.update!(default_people_count: 3)
    create_menu(Date.new(2025, 3, 3))

    travel_to Time.utc(2026, 11, 15, 12) do # Sunday
      post "/menus/generate", as: :json
      assert_response :created
      generated = response.parsed_body.fetch("data")
      assert_equal ["2026-11-16", "2026-11-22", 3], generated.values_at("week_start", "week_end", "people_count")
      assert_equal Weekday::NAMES, generated.fetch("days").pluck("weekday")
      assert_equal "2026-11-22", generated.dig("days", 6, "date")
      assert_equal MealType::CODES, generated.dig("days", 0, "meals").pluck("meal_type")

      create_menu(Date.new(2026, 11, 2))
      get "/menus", as: :json
      assert_response :ok
      menus = response.parsed_body.fetch("data")
      assert_equal generated, menus.first
      assert_equal %w[2026-11-16 2026-11-02 2025-03-03], menus.pluck("week_start")

      assert_no_difference "Menu.count" do
        post "/menus/generate", as: :json
      end
      assert_response :ok
      assert_equal [generated["id"], 3], response.parsed_body.fetch("data").values_at("id", "people_count")
    end
  end

  test "people updates persist and accept only the people count" do
    menu = create_menu(Date.new(2026, 11, 16))
    patch "/menus/#{menu.id}", params: { people_count: 3, week_start: "2000-01-03" }, as: :json
    assert_response :ok
    assert_equal 3, response.parsed_body.dig("data", "people_count")
    assert_equal Date.new(2026, 11, 16), menu.reload.week_start
  end

  test "invalid people updates return field errors and keep the saved count" do
    menu = create_menu(people_count: 2)
    [0, -1, 101, 1.5, "2.5", "2people", nil, true, [], {}, 2**63].each do |invalid|
      patch "/menus/#{menu.id}", params: { people_count: invalid }, as: :json
      assert assert_error(:unprocessable_content, "validation_failed", invalid.inspect).dig("fields", "people_count").present?,
        invalid.inspect
      assert_equal 2, menu.reload.people_count
    end
  end

  test "invalid generation input does not replace the existing week" do
    create_generation_pool
    travel_to Time.utc(2026, 11, 9, 12) do
      menu = create_menu(MenuGenerationService.next_week.start, people_count: 2)
      slot = schedule_meal(menu, Meal.first, weekday: :monday, meal_type: Meal.first.meal_types.first)
      [0, 1.5, nil, [], {}, 2**63].each do |invalid|
        assert_no_difference ["Menu.count", "MenuSlot.count"] do
          post "/menus/generate", params: { people_count: invalid }, as: :json
        end
        assert assert_error(:unprocessable_content, "validation_failed", invalid.inspect).dig("fields", "people_count").present?,
          invalid.inspect
        assert MenuSlot.exists?(slot.id)
      end
    end
  end

  test "home reads the week of the client date and the week after it, whatever the server clock says" do
    travel_to Time.utc(2026, 11, 23, 0, 30) do # Monday in UTC, still Sunday west of UTC
      current = create_menu(Date.new(2026, 11, 16))
      upcoming = create_menu(Date.new(2026, 11, 23))
      create_meal("Rice", :dinner)

      get "/menus/home", params: { date: "2026-11-22" }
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
      get "/menus/home", params: query
      assert_field_error("date", "invalid", query.inspect)
    end

    create_meal("Archived", :dinner).archive!
    get "/menus/home", params: { date: "2026-11-22" }
    assert_response :ok
    home = response.parsed_body.fetch("data")
    assert_equal [nil, nil, false, false], home.values_at("current_menu", "next_week_menu_id", "has_menus", "has_meals")
  end

  test "summaries list weeks newest first" do
    older = create_menu(Date.new(2026, 11, 16))
    newer = create_menu(Date.new(2026, 11, 23), people_count: 2)
    get "/menus/summaries"
    assert_response :ok
    assert_equal [
      { "id" => newer.id, "week_start" => "2026-11-23", "week_end" => "2026-11-29", "people_count" => 2 },
      { "id" => older.id, "week_start" => "2026-11-16", "week_end" => "2026-11-22", "people_count" => 1 }
    ], response.parsed_body.fetch("data")
  end

  test "home, the menu index, and summaries batch their queries as history grows" do
    travel_to Time.utc(2026, 11, 16, 12)
    current = create_menu(Date.new(2026, 11, 16))
    first = create_meal("Breakfast", :breakfast, preferred_days: %i[monday])
    second = create_meal("Lunch", :lunch, servings: 2)
    add_recipe_row(first, "Rice", 100)
    schedule_meal(current, second, weekday: :monday, meal_type: :lunch)
    schedule_meal(current, first, weekday: :monday, meal_type: :breakfast)

    home_path = "/menus/home?date=2026-11-16"
    home_before = count_selects { get home_path }
    assert_response :ok
    assert_operator home_before, :<=, 16
    home = response.parsed_body.fetch("data")
    day_meals = home.dig("current_menu", "days", 0, "meals")
    assert_equal [[first.id, "breakfast"], [second.id, "lunch"]], day_meals.pluck("id", "meal_type")
    assert_equal ["monday"], day_meals.first.fetch("preferred_days")
    assert_equal "Rice", day_meals.first.dig("ingredients", 0, "name")
    index_before = count_selects { get "/menus" }
    summaries_before = count_selects { get "/menus/summaries" }

    12.times do |index|
      past = create_menu(current.week_start - (index + 1).weeks)
      schedule_meal(past, first, weekday: :monday, meal_type: :breakfast)
    end

    assert_equal home_before, count_selects { get home_path }
    assert_equal home, response.parsed_body.fetch("data")
    assert_equal index_before, count_selects { get "/menus" }
    assert_equal 13, response.parsed_body.fetch("data").size
    assert_equal summaries_before, count_selects { get "/menus/summaries" }
    assert_equal 13, response.parsed_body.fetch("data").size
  end

  test "the shopping preview uses live recipe data and the saved people count" do
    menu = create_menu(Date.new(2026, 11, 16), people_count: 4)
    meal = create_meal("Rice", :dinner, servings: 2)
    row = add_recipe_row(meal, "Rice", 100)
    schedule_meal(menu, meal, weekday: :monday)

    get "/menus/#{menu.id}/shopping_list", as: :json
    assert_response :ok
    assert_equal({ "menu_id" => menu.id, "week_start" => "2026-11-16", "week_end" => "2026-11-22", "people_count" => 4,
      "categories" => ShoppingCategory.catalog.as_json,
      "items" => [{ "ingredient_id" => row.ingredient_id, "name" => "Rice", "shopping_category" => "uncategorized",
        "quantity" => "200", "unit" => "g", "package_name" => nil, "needed_quantity" => "200", "needed_unit" => "g",
        "leftovers" => [], "status" => "calculated", "missing_equivalence" => nil, "meal_ids" => [meal.id] }],
      "meals_without_ingredients" => [] }, response.parsed_body.fetch("data"))

    row.update!(quantity: 150)
    row.ingredient.update!(name: "White rice", shopping_category: "pantry")
    patch "/menus/#{menu.id}", params: { people_count: 2 }, as: :json
    get "/menus/#{menu.id}/shopping_list", as: :json
    assert_equal ["White rice", "pantry", "150"], response.parsed_body.dig("data", "items", 0).values_at("name", "shopping_category", "quantity")
  end

  test "missing menus return menu_not_found for shopping previews, updates, and reads" do
    [SecureRandom.uuid_v7, "0"].each do |id|
      get "/menus/#{id}/shopping_list", as: :json
      assert_equal({ "error" => { "code" => "menu_not_found" } }, response.parsed_body)
      patch "/menus/#{id}", params: { people_count: 2 }, as: :json
      assert_error(:not_found, "menu_not_found")
      get "/menus/#{id}", as: :json
      assert_error(:not_found, "menu_not_found")
    end
  end
end
