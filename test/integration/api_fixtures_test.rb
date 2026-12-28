# frozen_string_literal: true

require "test_helper"
require "minitest/mock"

# Builds one household's week through the API, records a request and response
# for every route and error code, and compares them with the files in
# docs/fixtures/. Record IDs come from a counter and the clock is frozen, so
# the same scenario always gives the same files. Run with FIXTURES=write to
# rewrite them after an intended contract change. As in docs/reference/api.md,
# recorded paths are relative to the /api base path.
class ApiFixturesTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  include ManagementRequests
  include ActionCable::TestHelper
  include CookbookIngredients

  DIRECTORY = Rails.root.join("docs/fixtures")
  MISSING_ID = "0193a1f2-ffff-7fff-8fff-ffffffffffff"
  ID_FORMAT = "0193a1f2-0000-7000-8000-%012d"
  # The shared foods the scenario uses: English and Spanish name, store section,
  # weights of a cup and a piece, and synonyms.
  FOODS = [
    ["Canned tuna in water", "Atún en lata", "pantry", 154, nil, ["Atún", "Atún en agua"], ["Tuna"]],
    ["Mayonnaise", "Mayonesa", "pantry", 220, nil, ["Mahonesa"], ["Mayo"]],
    ["Onion", "Cebolla", "produce", 160, 110, ["Cebollas", "Cebolla blanca"], ["Onions", "Yellow onion", "White onion"]],
    ["Red onion", "Cebolla morada", "produce", 160, 110, ["Cebolla roja", "Cebolla"], ["Red onions", "Purple onion", "Onion"]],
    ["Tomato", "Tomate", "produce", 180, 123, ["Tomates", "Tomate rojo", "Tomate bola"], ["Tomatoes"]],
    ["Rice", "Arroz", "pantry", 185, nil, ["Arroz blanco", "Arroz de grano largo"], ["White rice", "Long grain rice"]],
    ["Rolled oats", "Avena", "pantry", 81, nil, ["Hojuelas de avena", "Avena en hojuelas"], ["Oats", "Oatmeal", "Porridge oats"]],
    ["Milk", "Leche", "dairy_eggs", 244, nil, ["Leche entera", "Leche de vaca"], ["Whole milk"]],
    ["French bread", "Baguette", "bakery_tortillas", nil, 324, ["Pan francés", "Baguet", "Pan"], ["Vienna bread", "Bread"]],
    ["Garlic", "Ajo", "produce", 136, 3, ["Ajos", "Diente de ajo", "Dientes de ajo"], ["Garlic clove", "Garlic cloves"]],
    ["Onion powder", "Cebolla en polvo", "pantry", 110.4, nil, ["Cebolla molida"], []],
    ["Pasta", "Pasta", "pantry", nil, nil, ["Pasta seca", "Sopa de pasta"], ["Dry pasta"]]
  ].freeze

  setup do
    @fixtures = Hash.new { |files, file| files[file] = {} }
    @routes = Set.new
    @events = {}
    @next_id = 0
    travel_to Time.utc(2026, 12, 4, 12) # Friday; the next week starts 2026-12-07
  end

  test "every route and error code has a fixture that matches the API" do
    authentication
    realtime_tickets
    cookbook

    SecureRandom.stub(:uuid_v7, -> { format(ID_FORMAT, @next_id += 1) }) do
      build_scenario
      household_accounts
    end

    assert_empty documented_routes - @routes.to_a, "routes without a fixture"
    recorded_errors = @fixtures.values.flat_map(&:values).filter_map do |entry|
      code = entry.dig("response", "body", "error", "code")
      [code, entry.dig("response", "status")] if code
    end
    assert_empty documented_errors - recorded_errors, "error codes without a fixture"

    if ENV["FIXTURES"] == "write"
      @fixtures.each { |file, entries| DIRECTORY.join(file).write("#{JSON.pretty_generate(entries)}\n") }
    else
      @fixtures.each { |file, entries| assert_fixture_file(file, entries) }
    end
  end

  private

  def create_default_authenticated_member
    # Keep the account placeholders separate from the recipe IDs.
    account_id = 900
    SecureRandom.stub(:uuid_v7, -> { format(ID_FORMAT, account_id += 1) }) do
      @household = create_household(people_count: 1)
      super
    end
  end

  def authentication
    file = "authentication.json"
    example file, "signIn", :get, "/api/auth/sign_in?return_to=%2Fmeals&locale=es", keep_headers: %w[Cache-Control]
    example file, "signInFailed", :get, "/api/auth/callback?error=access_denied", keep_headers: %w[Location Cache-Control]
    example file, "unauthenticated", :get, "/api/me", headers: { "Cookie" => nil }, keep_headers: %w[Cache-Control]
    example file, "invalidOrigin", :patch, "/api/settings", body: { default_people_count: 2 },
      headers: { "Origin" => "https://other.example.test" }, keep_headers: %w[Cache-Control]
    example file, "me", :get, "/api/me", keep_headers: %w[Cache-Control]
    example file, "signOut", :delete, "/api/auth/session", headers: session_headers(@authenticated_membership.user),
      keep_headers: %w[Cache-Control]
  end

  def realtime_tickets
    example "realtime.json", "issueTicket", :post, "/api/realtime/tickets", keep_headers: %w[Cache-Control] do |body|
      data = body.fetch("data")
      data["ticket"] = "<ticket>" if data.key?("ticket")
      data["expires_at"] = "<expires_at>" if data.key?("expires_at")
    end
  end

  def cookbook
    file = "cookbook.json"
    id = 10_000
    # Keep the listed foods and generated IDs separate from the week scenario.
    Household.transaction(requires_new: true) do
      household.setting.update!(default_people_count: 4)
      SecureRandom.stub(:uuid_v7, -> { format(ID_FORMAT, id += 1) }) do
        load_cookbook_ingredients
        call(:post, "/api/cookbook/copies", body: { codes: ["huevos_rancheros"], locale: "es" })
        assert_response :created
        example file, "listExcerpt", :get, "/api/cookbook" do |body|
          codes = %w[huevos_rancheros huevos_mexicana tinga_pollo sopa_fideo]
          body.fetch("data").select! { |recipe| codes.include?(recipe.fetch("code")) }
        end
        example file, "copy", :post, "/api/cookbook/copies",
          body: { codes: %w[huevos_mexicana huevos_rancheros], locale: "es" }
        example file, "invalid", :post, "/api/cookbook/copies", body: { codes: ["unknown", 1], locale: "fr" }
      end
      raise ActiveRecord::Rollback
    end
  end

  def build_scenario
    reference_data
    settings
    example "menus.json", "insufficientMeals", :post, "/api/menus", body: { week_start: "2026-12-07" }
    ingredients_and_meals
    menu = menus
    shopping_list_before_changes(menu)
    slots(menu)
    shopping_list_after_changes(menu)
    example "meals.json", "list", :get, "/api/meals"
    example "ingredients.json", "list", :get, "/api/ingredients"
  end

  def household_accounts
    file = "household.json"
    owner_id = @authenticated_membership.id
    @authenticated_membership.update!(joined_at: Time.current)
    example file, "read", :get, "/api/household", keep_headers: %w[Cache-Control]
    example file, "rename", :patch, "/api/household", body: { name: "Test kitchen" }, keep_headers: %w[Cache-Control]

    subject = "auth0|guest"
    invitation = { email: "guest@example.test", name: "Guest Cook" }
    expect_management_token
    expect_management "POST", "/api/v2/users", Net::HTTPCreated, { user_id: subject }
    expect_password_link subject
    invited = example(file, "invite", :post, "/api/household/members", body: invitation,
      keep_headers: %w[Cache-Control]).dig("data", "member", "id")
    example file, "emailTaken", :post, "/api/household/members", body: invitation
    invite_path = "/api/household/members/#{invited}"
    expect_password_link subject, url: "#{TICKET_URL}-new"
    example file, "setPasswordLink", :post, "#{invite_path}/set_password_link", keep_headers: %w[Cache-Control]

    guest = session_headers(User.find_by!(subject: subject))
    example file, "ownerRequired", :patch, "/api/household", body: { name: "Another kitchen" }, headers: guest
    Membership.find(invited).update!(joined_at: Time.current)
    example file, "memberJoined", :post, "#{invite_path}/set_password_link"
    example file, "memberNotFound", :delete, "/api/household/members/#{MISSING_ID}"
    example file, "cannotRemoveSelf", :delete, "/api/household/members/#{owner_id}"
    expect_delete_login subject, status: Net::HTTPTooManyRequests
    example file, "accountServiceUnavailable", :delete, invite_path, keep_headers: %w[Cache-Control]
    expect_delete_login subject
    example file, "remove", :delete, invite_path, keep_headers: %w[Cache-Control]

    expect_block_login AuthenticatedRequests::SUBJECT, true
    example file, "leave", :delete, "/api/me", keep_headers: %w[Cache-Control]
    assert_empty management_requests
  end

  def reference_data
    example "reference-data.json", "units", :get, "/api/units"
    example "reference-data.json", "mealTypes", :get, "/api/meal_types"
    example "reference-data.json", "shoppingCategories", :get, "/api/shopping_categories"
  end

  def settings
    example "settings.json", "read", :get, "/api/settings"
    example "settings.json", "update", :patch, "/api/settings", body: { default_people_count: 2 }
    example "settings.json", "invalid", :patch, "/api/settings", body: { default_people_count: 0 }
  end

  def ingredients_and_meals
    foods = FOODS.to_h do |name_en, name_es, category, cup, piece, synonyms_es, synonyms_en|
      [name_en, create_listed_ingredient(name_en, name_es: name_es, shopping_category: category,
        grams_per_cup: cup, grams_per_piece: piece, synonyms_es: synonyms_es, synonyms_en: synonyms_en).id]
    end
    @tuna, @mayonnaise, @onion = foods.values_at("Canned tuna in water", "Mayonnaise", "Onion")
    additions
    buying
    meals
    ingredient_conflicts
    buying_errors
  end

  def additions
    file = "ingredients.json"
    @salsa = example(file, "create", :post, "/api/ingredients", body: {
      name: "Salsa de la abuela", shopping_category: "pantry"
    }).dig("data", "id")
    example file, "update", :patch, "/api/ingredients/#{@salsa}", body: { name: "Salsa verde de la abuela" }
    example file, "invalid", :post, "/api/ingredients", body: { name: " ", shopping_category: "snacks" }
    example file, "nameTooLong", :post, "/api/ingredients", body: { name: "Salsa " * 21 }
    example file, "nameNotText", :post, "/api/ingredients", body: { name: 5 }
    example file, "nameTaken", :post, "/api/ingredients", body: { name: "Tomate" }
    example file, "updateListed", :patch, "/api/ingredients/#{@onion}", body: { name: "White onion" }
    chile = call(:post, "/api/ingredients", body: { name: "Chile en polvo casero" }).dig("data", "id")
    example file, "delete", :delete, "/api/ingredients/#{chile}"
    example file, "notFound", :delete, "/api/ingredients/#{MISSING_ID}"
  end

  def buying
    file = "ingredients.json"
    example file, "buyingPackage", :put, "/api/ingredients/#{@tuna}/buying", body: {
      buy_by: "package", package_name: "can", package_size: "140", package_size_unit: "g", brand: "Dolores"
    }
    example file, "buyingWithCorrection", :put, "/api/ingredients/#{@mayonnaise}/buying", body: {
      buy_by: "package", package_name: "jar", package_size: "390", package_size_unit: "g", brand: "McCormick",
      grams_per_cup: "208"
    }
    example file, "buyingByPiece", :put, "/api/ingredients/#{@onion}/buying", body: { buy_by: "piece" }
    call :put, "/api/ingredients/#{Ingredient.find_by!(code: "rice").id}/buying", body: {
      buy_by: "package", package_name: "bag", package_size: "1", package_size_unit: "kg", brand: "Verde Valle"
    }
  end

  def meals
    @tuna_salad = example("meals.json", "create", :post, "/api/meals", body: {
      name: "Tuna salad", instructions: "Mix and serve cold.", servings: 2, recipe_url: nil,
      meal_types: ["lunch"], preferred_days: [],
      ingredients: [
        { ingredient_id: @tuna, quantity: "1", unit: "package", note: "drained" },
        { name: "Mayonesa", quantity: "⅓", unit: "cup" },
        { name: "Onion", quantity: "1/2", unit: "piece" }
      ]
    }).dig("data", "id")
    @oatmeal = save_meal(name: "Oatmeal", servings: 1, meal_types: ["breakfast"], preferred_days: %w[monday wednesday friday],
      ingredients: [{ name: "Rolled oats", quantity: 50, unit: "g" }, { name: "Milk", quantity: "1", unit: "cup" }])
    save_meal(name: "Rice bowl", servings: 2, meal_types: ["dinner"],
      ingredients: [{ name: "Rice", quantity: 150, unit: "g" }, { name: "Rice", quantity: "1/2", unit: "cup" },
        { name: "Tomate", quantity: 2, unit: "piece" }, { name: "Red onion", quantity: 100, unit: "g" },
        { ingredient_id: @salsa, quantity: "1/4", unit: "cup" }])
    garlic_bread = example("meals.json", "createWithWarnings", :post, "/api/meals", body: {
      name: "Garlic bread", servings: 4, meal_types: ["dinner"],
      ingredients: [
        { name: "Baguette", quantity: 1, unit: "piece" },
        { name: "Garlic", quantity: 80, unit: "piece" },
        { name: "Garlic", quantity: 2, unit: "piece" },
        { name: "Onion powder", quantity: 1, unit: "teaspoon" }
      ]
    }).dig("data", "id")
    meal_errors
    example "meals.json", "show", :get, "/api/meals/#{@tuna_salad}"
    example "meals.json", "notFound", :get, "/api/meals/#{MISSING_ID}"
    example "meals.json", "archive", :delete, "/api/meals/#{garlic_bread}"
    example "meals.json", "listArchived", :get, "/api/meals?archived=true"
  end

  def meal_errors
    example "meals.json", "invalid", :post, "/api/meals", body: {
      name: " ", servings: 0, meal_types: [], ingredients: [{ name: "Salt", quantity: "0", unit: "pinch" }]
    }
    example "meals.json", "invalidRows", :post, "/api/meals", body: {
      name: "Tuna salad", servings: 2, recipe_url: "ftp://example.test", meal_types: ["snack"], preferred_days: ["someday"],
      ingredients: [
        { ingredient_id: MISSING_ID, quantity: 1, unit: "g" },
        { quantity: 1, unit: "g" },
        { name: "Tomate", quantity: 1, unit: "package" },
        { name: "Tomate", quantity: 1, unit: "g", note: 5 },
        { name: "Chile ancho", quantity: 1, unit: "g", shopping_category: "snacks" }
      ]
    }
    example "meals.json", "invalidShape", :post, "/api/meals", body: {
      name: "Caldo de pollo " * 9, servings: "two", meal_types: ["dinner"], ingredients: "eggs"
    }
    example "meals.json", "invalidLengths", :post, "/api/meals", body: {
      name: "Caldo de pollo", servings: "2.5", recipe_url: "https://example.test/#{"a" * 2048}", meal_types: ["dinner"],
      ingredients: [{ name: "Chile " * 21, quantity: 1, unit: "g" }]
    }
  end

  def ingredient_conflicts
    example "ingredients.json", "inUse", :delete, "/api/ingredients/#{@salsa}"
    example "ingredients.json", "usedInPackages", :put, "/api/ingredients/#{@tuna}/buying", body: { buy_by: "weight" }
  end

  def buying_errors
    file = "ingredients.json"
    path = "/api/ingredients/#{@onion}/buying"
    example file, "buyingInvalid", :put, path, body: {
      buy_by: "crate", grams_per_cup: "a lot", grams_per_piece: "0", brand: 5, omit_from_shopping_list: "yes"
    }
    example file, "buyingPackageBlank", :put, path, body: { buy_by: "package" }
    example file, "buyingPackageInvalid", :put, path, body: {
      buy_by: "package", package_name: "sack", package_size: "2000000", package_size_unit: "lb", brand: "Marca " * 21
    }
    example file, "buyingNotFound", :put, "/api/ingredients/#{MISSING_ID}/buying", body: { buy_by: "piece" }
  end

  # One meal per meal type is active, so the plan is fully determined.
  def menus
    menu = example("menus.json", "create", :post, "/api/menus", body: { week_start: "2026-12-07" }).dig("data", "id")
    example "menus.json", "exists", :post, "/api/menus", body: { week_start: "2026-12-07" }
    example "menus.json", "invalidWeekStart", :post, "/api/menus", body: { week_start: "2026-12-09" }
    example "menus.json", "regenerate", :post, "/api/menus/#{menu}/regenerate", body: { date: "2026-12-04" }
    example "menus.json", "inPast", :post, "/api/menus/#{menu}/regenerate", body: { date: "2026-12-14" }
    example "menus.json", "update", :patch, "/api/menus/#{menu}", body: { people_count: 3 }
    example "menus.json", "invalidPeopleCount", :patch, "/api/menus/#{menu}", body: { people_count: 101 }
    example "menus.json", "show", :get, "/api/menus/#{menu}"
    example "menus.json", "notFound", :get, "/api/menus/#{MISSING_ID}"
    example "menus.json", "list", :get, "/api/menus"
    example "menus.json", "home", :get, "/api/home?date=2026-12-04"
    example "menus.json", "homeInvalidDate", :get, "/api/home?date=2026-12-32"
    example "menus.json", "shoppingPreview", :get, "/api/menus/#{menu}/shopping_preview"
    menu
  end

  def shopping_list_before_changes(menu)
    path = "/api/menus/#{menu}/shopping_list"
    example "shared-shopping-list.json", "beforeStart", :get, path, keep_headers: %w[Cache-Control]
    example "shared-shopping-list.json", "missingList", :patch, "#{path}/items/#{MISSING_ID}", body: { checked: true }
    @events["list_changed"] = capture_event(menu) do
      example "shared-shopping-list.json", "start", :post, path, keep_headers: %w[ETag]
    end
    example "shared-shopping-list.json", "repeatStart", :post, path, keep_headers: %w[ETag]
    example "shared-shopping-list.json", "readSaved", :get, path, keep_headers: %w[ETag Cache-Control]
    example "shared-shopping-list.json", "notModified", :get, path, headers: { "If-None-Match" => '"1"' },
      keep_headers: %w[ETag]

    item = ShoppingList.find_by!(menu_id: menu).items.find_by!(ingredient_id: @tuna).id
    @events["item_changed"] = capture_event(menu) do
      example "shared-shopping-list.json", "check", :patch, "#{path}/items/#{item}", body: { checked: true }
    end
    example "shared-shopping-list.json", "uncheck", :patch, "#{path}/items/#{item}", body: { checked: false }
    call :patch, "#{path}/items/#{item}", body: { checked: true }
    example "shared-shopping-list.json", "missingItem", :patch, "#{path}/items/#{MISSING_ID}", body: { checked: true }
    example "shared-shopping-list.json", "invalidCheck", :patch, "#{path}/items/#{item}", body: { checked: "true" }
    example "shared-shopping-list.json", "missingMenu", :get, "/api/menus/#{MISSING_ID}/shopping_list"
    busy = ->(**) { raise ActiveRecord::LockWaitTimeout }
    Household.stub(:transaction, busy) { example "shared-shopping-list.json", "busy", :post, path }
  end

  # Edits after generation: Tuna salad also suits dinner, and two new meals
  # give the slots replacements.
  def slots(menu)
    example "meals.json", "update", :put, "/api/meals/#{@tuna_salad}", body: {
      name: "Tuna salad", instructions: "Mix and serve cold.", servings: 2, recipe_url: nil,
      meal_types: %w[lunch dinner], preferred_days: [],
      ingredients: [
        { ingredient_id: @tuna, quantity: "1", unit: "package", note: "drained" },
        { ingredient_id: @mayonnaise, quantity: "1/3", unit: "cup" },
        { ingredient_id: @onion, quantity: "1/2", unit: "piece" }
      ]
    }
    pasta = save_meal(name: "Pasta", servings: 2, meal_types: %w[lunch dinner],
      ingredients: [{ name: "Pasta", quantity: 200, unit: "g" }])
    lentil_soup = save_meal(name: "Lentil soup", servings: 4, meal_types: %w[lunch dinner])

    slot = ->(weekday, meal_type) { MenuSlot.find_by!(menu_id: menu, weekday: Weekday.number_of(weekday), meal_type: meal_type).id }
    monday_lunch, tuesday_lunch, wednesday_lunch, thursday_dinner =
      [%w[monday lunch], %w[tuesday lunch], %w[wednesday lunch], %w[thursday dinner]].map { |day, type| slot.call(day, type) }
    slots = "/api/menus/#{menu}/slots"
    swaps = "/api/menus/#{menu}/swaps"
    ref = ->(id, meal) { { slot_id: id, expected_meal_id: meal } }

    @events["menu_changed"] = capture_event(menu) do
      example "slots.json", "replace", :patch, "#{slots}/#{tuesday_lunch}", body: { expected_meal_id: @tuna_salad, meal_id: pasta }
    end
    example "slots.json", "options", :get, "#{slots}/#{monday_lunch}/options"
    example "slots.json", "swap", :post, swaps, body: { a: ref.call(monday_lunch, @tuna_salad), b: ref.call(tuesday_lunch, pasta) }
    call :patch, "#{slots}/#{thursday_dinner}", body: { expected_meal_id: MenuSlot.find(thursday_dinner).meal_id, meal_id: lentil_soup }

    example "slots.json", "staleSlot", :patch, "#{slots}/#{monday_lunch}", body: { expected_meal_id: @tuna_salad, meal_id: lentil_soup }
    example "slots.json", "mealAlreadyScheduled", :patch, "#{slots}/#{wednesday_lunch}", body: { expected_meal_id: @tuna_salad, meal_id: pasta }
    example "slots.json", "incompatibleMealType", :patch, "#{slots}/#{wednesday_lunch}", body: { expected_meal_id: @tuna_salad, meal_id: @oatmeal }
    example "slots.json", "replaceUnknownMeal", :patch, "#{slots}/#{wednesday_lunch}", body: { expected_meal_id: @tuna_salad, meal_id: MISSING_ID }
    example "slots.json", "invalidSwap", :post, swaps, body: { a: ref.call(monday_lunch, pasta), b: ref.call(monday_lunch, pasta) }
    example "slots.json", "duplicateDailyMeal", :post, swaps, body: { a: ref.call(wednesday_lunch, @tuna_salad), b: ref.call(thursday_dinner, lentil_soup) }
    example "slots.json", "swapMissingSlot", :post, swaps, body: { a: ref.call(monday_lunch, pasta) }
    example "slots.json", "slotNotFound", :get, "#{slots}/#{MISSING_ID}/options"
  end

  def shopping_list_after_changes(menu)
    path = "/api/menus/#{menu}/shopping_list"
    example "shared-shopping-list.json", "stale", :get, path, headers: { "If-None-Match" => '"4"' },
      keep_headers: %w[ETag Cache-Control]
    example "shared-shopping-list.json", "refresh", :post, "#{path}/refresh", keep_headers: %w[ETag]
    @fixtures["shared-shopping-list.json"]["realtime"] = JSON.parse({
      path: "/cable", connection_accepted: false, subscription: { channel: "ShoppingListChannel", menu_id: menu }, events: @events
    }.to_json)
  end

  # Sends a request and records it under `key` in `file`. Only the named
  # response headers are kept; Rails adds others to every response. Session
  # tokens use a placeholder so fixtures are stable across runs.
  def example(file, key, method, path, body: nil, headers: {}, keep_headers: [])
    raise ArgumentError, "#{file} #{key} is recorded twice" if @fixtures[file].key?(key)

    parsed = call(method, path, body: body, headers: headers)
    yield parsed if block_given?
    request_headers = body.nil? ? headers.compact : { "Content-Type" => "application/json", **headers.compact }
    request_headers["Cookie"] = "#{SessionCookies.session_name}=<session_token>" if request_headers.key?("Cookie")
    entry = {
      request: { method: method.to_s.upcase, path: path.delete_prefix("/api"), headers: request_headers.presence, body: body }.compact,
      response: { status: response.status, headers: keep_headers.to_h { |name| [name, response.headers[name]] }.compact.presence, body: parsed }.compact
    }
    @fixtures[file][key] = JSON.parse(entry.to_json)
    parsed
  end

  # Sends a request without recording it and returns the parsed body.
  def call(method, path, body: nil, headers: {})
    public_send(method, path, params: body, headers: headers, **(body.nil? ? {} : { as: :json }))
    @routes << [method.to_s.upcase, request.route_uri_pattern.delete_suffix("(.:format)")]
    response.media_type == "application/json" ? response.parsed_body : nil
  end

  def save_meal(**document)
    body = call(:post, "/api/meals", body: document)
    assert_response :created
    body.dig("data", "id")
  end

  def capture_event(menu, &block) = capture_broadcasts(ShoppingListChannel.broadcasting_for(menu), &block).sole

  def documented_routes
    Rails.application.routes.routes.filter_map do |route|
      next if route.internal || route.defaults[:controller].nil? || route.defaults[:controller].start_with?("rails/")

      [route.verb, route.path.spec.to_s.delete_suffix("(.:format)")]
    end.uniq
  end

  # The error code table of docs/reference/api.md.
  def documented_errors
    Rails.root.join("docs/reference/api.md").read.scan(/^\| `([a-z_]+)` \| `(\d{3})` \|/).map { |code, status| [code, status.to_i] }
  end

  def assert_fixture_file(file, entries)
    path = DIRECTORY.join(file)
    assert path.exist?, "#{file} is missing; run with FIXTURES=write"
    saved = JSON.parse(path.read)
    assert_equal saved.keys.sort, entries.keys.sort, "#{file} lists other examples; run with FIXTURES=write after reviewing"
    entries.each { |key, entry| assert_equal saved[key], entry, "#{file} #{key} differs from the API" }
  end
end
