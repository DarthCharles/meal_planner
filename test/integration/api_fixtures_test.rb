# frozen_string_literal: true

require "test_helper"
require "minitest/mock"

# Builds one household's week through the API, records a request and response
# for every route and error code, and compares them with the files in
# docs/fixtures/. Record IDs come from a counter and the clock is frozen, so
# the same scenario always gives the same files. Run with FIXTURES=write to
# rewrite them after an intended contract change.
class ApiFixturesTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  include ManagementRequests
  include ActionCable::TestHelper

  DIRECTORY = Rails.root.join("docs/fixtures")
  MISSING_ID = "0193a1f2-ffff-7fff-8fff-ffffffffffff"
  ID_FORMAT = "0193a1f2-0000-7000-8000-%012d"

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
    SecureRandom.stub(:uuid_v7, -> { format(ID_FORMAT, account_id += 1) }) { super }
  end

  def authentication
    example "authentication.json", "unauthenticated", :get, "/me",
      headers: { "Authorization" => nil }, keep_headers: %w[WWW-Authenticate Cache-Control]

    @jwks_offline = true
    example "authentication.json", "authenticationUnavailable", :get, "/me", keep_headers: %w[Cache-Control]
    @jwks_offline = false
    @jwks_time = 1031

    example "authentication.json", "accountRequired", :get, "/me",
      headers: auth_headers({ "sub" => "social|unassigned" }), keep_headers: %w[Cache-Control]
    example "authentication.json", "me", :get, "/me", keep_headers: %w[Cache-Control]
  end

  def realtime_tickets
    example "realtime.json", "issueTicket", :post, "/realtime/tickets", keep_headers: %w[Cache-Control] do |body|
      data = body.fetch("data")
      data["ticket"] = "<ticket>" if data.key?("ticket")
      data["expires_at"] = "<expires_at>" if data.key?("expires_at")
    end
  end

  def build_scenario
    reference_data
    settings
    example "menus.json", "insufficientMeals", :post, "/menus", body: { week_start: "2026-12-07" }
    ingredients_and_meals
    menu = menus
    shopping_list_before_changes(menu)
    slots(menu)
    shopping_list_after_changes(menu)
    example "meals.json", "list", :get, "/meals"
    example "ingredients.json", "list", :get, "/ingredients"
  end

  def household_accounts
    file = "household.json"
    owner_id = @authenticated_membership.id
    @authenticated_membership.update!(joined_at: Time.current)
    example file, "read", :get, "/household", keep_headers: %w[Cache-Control]
    example file, "rename", :patch, "/household", body: { name: "Test kitchen" }, keep_headers: %w[Cache-Control]

    subject = "auth0|guest"
    invitation = { email: "guest@example.test", name: "Guest Cook" }
    expect_management_token
    expect_management "POST", "/api/v2/users", Net::HTTPCreated, { user_id: subject }
    expect_password_link subject
    invited = example(file, "invite", :post, "/household/members", body: invitation,
      keep_headers: %w[Cache-Control]).dig("data", "member", "id")
    example file, "emailTaken", :post, "/household/members", body: invitation
    invite_path = "/household/members/#{invited}"
    expect_password_link subject, url: "#{TICKET_URL}-new"
    example file, "setPasswordLink", :post, "#{invite_path}/set_password_link", keep_headers: %w[Cache-Control]

    guest = auth_headers({ "sub" => subject, "#{AuthenticatedRequests::NAMESPACE}/email" => invitation[:email],
      "#{AuthenticatedRequests::NAMESPACE}/name" => invitation[:name] })
    example file, "ownerRequired", :patch, "/household", body: { name: "Another kitchen" }, headers: guest
    example file, "memberJoined", :post, "#{invite_path}/set_password_link"
    example file, "memberNotFound", :delete, "/household/members/#{MISSING_ID}"
    example file, "cannotRemoveSelf", :delete, "/household/members/#{owner_id}"
    expect_delete_login subject, status: Net::HTTPTooManyRequests
    example file, "accountServiceUnavailable", :delete, invite_path, keep_headers: %w[Cache-Control]
    expect_delete_login subject
    example file, "remove", :delete, invite_path, keep_headers: %w[Cache-Control]

    expect_block_login AuthenticatedRequests::SUBJECT, true
    example file, "leave", :delete, "/me", keep_headers: %w[Cache-Control]
    assert_empty management_requests
  end

  def reference_data
    example "reference-data.json", "units", :get, "/units"
    example "reference-data.json", "mealTypes", :get, "/meal_types"
    example "reference-data.json", "shoppingCategories", :get, "/shopping_categories"
  end

  def settings
    example "settings.json", "read", :get, "/settings"
    example "settings.json", "update", :patch, "/settings", body: { default_people_count: 2 }
    example "settings.json", "invalid", :patch, "/settings", body: { default_people_count: 0 }
  end

  def ingredients_and_meals
    @tuna_can = example("ingredients.json", "create", :post, "/ingredients", body: {
      name: "Tuna can", shopping_category: "pantry", buy_by: "package", package_name: "can",
      package_size: "140", package_size_unit: "g"
    }).dig("data", "id")
    example "ingredients.json", "invalid", :post, "/ingredients", body: { name: " ", buy_by: "crate" }

    @tuna_salad = example("meals.json", "create", :post, "/meals", body: {
      name: "Tuna salad", instructions: "Mix and serve cold.", servings: 2, recipe_url: nil,
      meal_types: ["lunch"], preferred_days: [],
      ingredients: [
        { ingredient_id: @tuna_can, quantity: "1", unit: "package", note: "drained" },
        { name: "Mayonnaise", quantity: "⅓", unit: "cup", shopping_category: "pantry" },
        { name: "Onion", quantity: "1/2", unit: "piece", shopping_category: "produce" }
      ]
    }).dig("data", "id")
    @oatmeal = save_meal(name: "Oatmeal", servings: 1, meal_types: ["breakfast"], preferred_days: %w[monday wednesday friday],
      ingredients: [{ name: "Rolled oats", quantity: 50, unit: "g", shopping_category: "pantry" },
        { name: "Milk", quantity: "1", unit: "cup", shopping_category: "dairy_eggs" }])
    save_meal(name: "Rice bowl", servings: 2, meal_types: ["dinner"],
      ingredients: [{ name: "Rice", quantity: 150, unit: "g", shopping_category: "pantry" },
        { name: "Red onion", quantity: 100, unit: "g", shopping_category: "produce" }])
    garlic_bread = example("meals.json", "createWithWarnings", :post, "/meals", body: {
      name: "Garlic bread", servings: 4, meal_types: ["dinner"],
      ingredients: [
        { name: "Baguette", quantity: 1, unit: "piece", shopping_category: "bakery_tortillas" },
        { name: "Garlic", quantity: 80, unit: "piece", shopping_category: "produce" },
        { name: "Garlic", quantity: 2, unit: "piece" },
        { name: "Onion powder", quantity: 1, unit: "teaspoon" }
      ]
    }).dig("data", "id")
    example "meals.json", "invalid", :post, "/meals", body: {
      name: " ", servings: 0, meal_types: [], ingredients: [{ name: "Salt", quantity: "0", unit: "pinch" }]
    }
    example "meals.json", "show", :get, "/meals/#{@tuna_salad}"
    example "meals.json", "notFound", :get, "/meals/#{MISSING_ID}"
    example "meals.json", "archive", :delete, "/meals/#{garlic_bread}"
    example "meals.json", "listArchived", :get, "/meals?archived=true"

    @mayonnaise, @onion, red_onion = ["mayonnaise", "onion", "red onion"].map { |name| Ingredient.find_by!(normalized_name: name).id }
    example "ingredients.json", "show", :get, "/ingredients/#{@onion}"
    example "ingredients.json", "update", :patch, "/ingredients/#{@mayonnaise}", body: {
      buy_by: "package", package_name: "jar", package_size: "390", package_size_unit: "g", grams_per_ml: "0.866667"
    }
    example "ingredients.json", "notFound", :get, "/ingredients/#{MISSING_ID}"
    example "ingredients.json", "merge", :post, "/ingredients/#{red_onion}/merge", body: { into_id: @onion }
    example "ingredients.json", "mergeMissingTarget", :post, "/ingredients/#{@onion}/merge", body: {}
    example "ingredients.json", "sameIngredient", :post, "/ingredients/#{@onion}/merge", body: { into_id: @onion }
    tuna = call(:post, "/ingredients", body: { name: "Tuna", buy_by: "weight" }).dig("data", "id")
    example "ingredients.json", "packageSizeRequired", :post, "/ingredients/#{@tuna_can}/merge", body: { into_id: tuna }
    example "ingredients.json", "inUse", :delete, "/ingredients/#{@onion}"
    example "ingredients.json", "delete", :delete, "/ingredients/#{tuna}"
  end

  # One meal per meal type is active, so the plan is fully determined.
  def menus
    menu = example("menus.json", "create", :post, "/menus", body: { week_start: "2026-12-07" }).dig("data", "id")
    example "menus.json", "exists", :post, "/menus", body: { week_start: "2026-12-07" }
    example "menus.json", "invalidWeekStart", :post, "/menus", body: { week_start: "2026-12-09" }
    example "menus.json", "regenerate", :post, "/menus/#{menu}/regenerate", body: { date: "2026-12-04" }
    example "menus.json", "inPast", :post, "/menus/#{menu}/regenerate", body: { date: "2026-12-14" }
    example "menus.json", "update", :patch, "/menus/#{menu}", body: { people_count: 3 }
    example "menus.json", "invalidPeopleCount", :patch, "/menus/#{menu}", body: { people_count: 101 }
    example "menus.json", "show", :get, "/menus/#{menu}"
    example "menus.json", "notFound", :get, "/menus/#{MISSING_ID}"
    example "menus.json", "list", :get, "/menus"
    example "menus.json", "home", :get, "/home?date=2026-12-04"
    example "menus.json", "homeInvalidDate", :get, "/home?date=2026-12-32"
    example "menus.json", "shoppingPreview", :get, "/menus/#{menu}/shopping_preview"
    menu
  end

  def shopping_list_before_changes(menu)
    path = "/menus/#{menu}/shopping_list"
    example "shared-shopping-list.json", "beforeStart", :get, path, keep_headers: %w[Cache-Control]
    example "shared-shopping-list.json", "missingList", :patch, "#{path}/items/#{MISSING_ID}", body: { checked: true }
    @events["list_changed"] = capture_event(menu) do
      example "shared-shopping-list.json", "start", :post, path, keep_headers: %w[ETag]
    end
    example "shared-shopping-list.json", "repeatStart", :post, path, keep_headers: %w[ETag]
    example "shared-shopping-list.json", "readSaved", :get, path, keep_headers: %w[ETag Cache-Control]
    example "shared-shopping-list.json", "notModified", :get, path, headers: { "If-None-Match" => '"1"' },
      keep_headers: %w[ETag]

    item = ShoppingList.find_by!(menu_id: menu).items.find_by!(name: "Tuna can").id
    @events["item_changed"] = capture_event(menu) do
      example "shared-shopping-list.json", "check", :patch, "#{path}/items/#{item}", body: { checked: true }
    end
    example "shared-shopping-list.json", "uncheck", :patch, "#{path}/items/#{item}", body: { checked: false }
    call :patch, "#{path}/items/#{item}", body: { checked: true }
    example "shared-shopping-list.json", "missingItem", :patch, "#{path}/items/#{MISSING_ID}", body: { checked: true }
    example "shared-shopping-list.json", "invalidCheck", :patch, "#{path}/items/#{item}", body: { checked: "true" }
    example "shared-shopping-list.json", "missingMenu", :get, "/menus/#{MISSING_ID}/shopping_list"
    busy = ->(**) { raise ActiveRecord::StatementInvalid.new("database is locked"), cause: SQLite3::BusyException.new }
    ShoppingList.stub(:transaction, busy) { example "shared-shopping-list.json", "busy", :post, path }
  end

  # Edits after generation: Tuna salad also suits dinner, and two new meals
  # give the slots replacements.
  def slots(menu)
    example "meals.json", "update", :put, "/meals/#{@tuna_salad}", body: {
      name: "Tuna salad", instructions: "Mix and serve cold.", servings: 2, recipe_url: nil,
      meal_types: %w[lunch dinner], preferred_days: [],
      ingredients: [
        { ingredient_id: @tuna_can, quantity: "1", unit: "package", note: "drained" },
        { ingredient_id: @mayonnaise, quantity: "1/3", unit: "cup" },
        { ingredient_id: @onion, quantity: "1/2", unit: "piece" }
      ]
    }
    pasta = save_meal(name: "Pasta", servings: 2, meal_types: %w[lunch dinner],
      ingredients: [{ name: "Pasta", quantity: 200, unit: "g", shopping_category: "pantry" }])
    lentil_soup = save_meal(name: "Lentil soup", servings: 4, meal_types: %w[lunch dinner])

    slot = ->(weekday, meal_type) { MenuSlot.find_by!(menu_id: menu, weekday: Weekday.number_of(weekday), meal_type: meal_type).id }
    monday_lunch, tuesday_lunch, wednesday_lunch, thursday_dinner =
      [%w[monday lunch], %w[tuesday lunch], %w[wednesday lunch], %w[thursday dinner]].map { |day, type| slot.call(day, type) }
    slots = "/menus/#{menu}/slots"
    swaps = "/menus/#{menu}/swaps"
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
    path = "/menus/#{menu}/shopping_list"
    example "shared-shopping-list.json", "stale", :get, path, headers: { "If-None-Match" => '"4"' },
      keep_headers: %w[ETag Cache-Control]
    example "shared-shopping-list.json", "refresh", :post, "#{path}/refresh", keep_headers: %w[ETag]
    @fixtures["shared-shopping-list.json"]["realtime"] = JSON.parse({
      path: "/cable", connection_accepted: false, subscription: { channel: "ShoppingListChannel", menu_id: menu }, events: @events
    }.to_json)
  end

  # Sends a request and records it under `key` in `file`. Only the named
  # response headers are kept; Rails adds others to every response. Signed
  # tokens use a placeholder so fixtures are stable across runs.
  def example(file, key, method, path, body: nil, headers: {}, keep_headers: [])
    raise ArgumentError, "#{file} #{key} is recorded twice" if @fixtures[file].key?(key)

    parsed = call(method, path, body: body, headers: headers)
    yield parsed if block_given?
    request_headers = body.nil? ? headers.compact : { "Content-Type" => "application/json", **headers.compact }
    if request_headers["Authorization"]&.match?(/\ABearer [\w-]+\.[\w-]+\.[\w-]+\z/)
      request_headers["Authorization"] = "Bearer <access_token>"
    end
    entry = {
      request: { method: method.to_s.upcase, path: path, headers: request_headers.presence, body: body }.compact,
      response: { status: response.status, headers: keep_headers.to_h { |name| [name, response.headers[name]] }.compact.presence, body: parsed }.compact
    }
    @fixtures[file][key] = JSON.parse(entry.to_json)
    parsed
  end

  # Sends a request without recording it and returns the parsed body.
  def call(method, path, body: nil, headers: {})
    public_send(method, path, params: body, headers: headers, **(body.nil? ? {} : { as: :json }))
    @routes << [method.to_s.upcase, request.route_uri_pattern.delete_suffix("(.:format)")]
    response.body.present? ? response.parsed_body : nil
  end

  def save_meal(**document)
    body = call(:post, "/meals", body: document)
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
