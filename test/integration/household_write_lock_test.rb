require "test_helper"

# Every write to a household's data locks the household row first. A write
# added without the lock belongs in this list.
class HouseholdWriteLockTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  include HouseholdAccountMembers

  LOCK = /FROM "households" .*FOR NO KEY UPDATE/
  WRITE = /\A(INSERT|UPDATE|DELETE)\b/

  # Answers every Auth0 call the account services make.
  class Management
    def create_login(**) = "auth0|invited"
    def create_password_link(**) = { set_password_url: "https://example.test", expires_at: Time.current }
    def set_blocked(**) = nil
    def delete_login(**) = nil
  end

  test "ingredient writes" do
    listed = create_listed_ingredient("Onion")
    addition = create_ingredient("Salsa")
    unused = create_ingredient("Chile en polvo")

    assert_locks_first("create") { post "/api/ingredients", params: { name: "Adobo" }, as: :json }
    assert_locks_first("update") { patch "/api/ingredients/#{addition.id}", params: { name: "Salsa verde" }, as: :json }
    assert_locks_first("buying") { put "/api/ingredients/#{listed.id}/buying", params: { buy_by: "piece" }, as: :json }
    assert_locks_first("destroy") { delete "/api/ingredients/#{unused.id}" }
  end

  test "meal and settings writes" do
    meal = create_meal("Soup", :dinner)
    attributes = { name: "Stew", servings: 2, meal_types: ["dinner"] }

    assert_locks_first("update") { put "/api/meals/#{meal.id}", params: attributes, as: :json }
    assert_locks_first("create") { post "/api/meals", params: attributes.merge(name: "Tacos"), as: :json }
    assert_locks_first("archive") { delete "/api/meals/#{meal.id}" }
    assert_locks_first("settings") { patch "/api/settings", params: { default_people_count: 3 }, as: :json }
    assert_locks_first("rename") { patch "/api/household", params: { name: "Home" }, as: :json }
  end

  test "menu and shopping list writes" do
    create_generation_pool(breakfast: 8, lunch: 8, dinner: 8)
    travel_to Time.utc(2026, 12, 7, 12)
    assert_locks_first("create") { post "/api/menus", params: { week_start: "2026-12-07" }, as: :json }
    menu = household.menus.sole
    path = "/api/menus/#{menu.id}"
    monday, tuesday = [1, 2].map { |weekday| menu.slots.find_by!(weekday: weekday, meal_type: "dinner") }
    add_recipe_row(monday.meal, "Rice", 100)
    unused = household.meals.tagged("dinner").where.not(id: menu.slots.select(:meal_id)).first!

    assert_locks_first("start") { post "#{path}/shopping_list" }
    item = menu.reload.shopping_list.items.sole
    assert_locks_first("check") { patch "#{path}/shopping_list/items/#{item.id}", params: { checked: true }, as: :json }
    assert_locks_first("people count") { patch path, params: { people_count: 4 }, as: :json }
    assert_locks_first("refresh") { post "#{path}/shopping_list/refresh" }
    assert_locks_first("swap") do
      post "#{path}/swaps", params: { a: { slot_id: monday.id, expected_meal_id: monday.meal_id },
        b: { slot_id: tuesday.id, expected_meal_id: tuesday.meal_id } }, as: :json
    end
    assert_locks_first("replace") do
      patch "#{path}/slots/#{monday.id}", params: { expected_meal_id: tuesday.meal_id, meal_id: unused.id }, as: :json
    end
    assert_locks_first("regenerate") { post "#{path}/regenerate", params: { date: "2026-12-07" }, as: :json }
  end

  test "account writes" do
    owner = @authenticated_membership
    accounts = HouseholdAccountService.new(management: Management.new)
    retention = HouseholdRetentionService.new(management: Management.new)
    guest = member("guest")

    assert_locks_first("ticket") { post "/api/realtime/tickets" }
    identity = AuthenticationService::Identity.new(issuer: guest.user.issuer, subject: guest.user.subject,
      email: nil, email_verified: false, name: "Guest")
    assert_locks_first("join") { UserSyncService.new.call(identity: identity) }
    assert_locks_first("sign in") { SessionService.new.start(user: guest.user) }
    assert_locks_first("remove") { accounts.remove(household: household, actor_id: owner.id, id: guest.id) }
    assert_locks_first("invite") do
      Rails.application.config.x.stub(:auth0, -> { SETTINGS }) do
        accounts.invite(household: household, actor_id: owner.id, email: "new@example.test", name: "New")
      end
    end
    assert_locks_first("leave") { accounts.leave(household: household, actor_id: owner.id) }
    assert household.reload.deleted_at?
    assert_locks_first("restore") { retention.restore(id: household.id) }
    household.reload.update!(deleted_at: 31.days.ago)
    assert_locks_first("purge") { retention.purge(household: household) }
    assert_not Household.exists?(household.id)
  end

  private

  # Runs a write that must succeed. Each transaction that changes data takes the
  # lock before it reads or changes anything else.
  def assert_locks_first(name, &write)
    statements = capture_statements(&write)
    assert_operator response.status, :<, 300, "#{name}: #{response.body}" if response

    writes = transactions(statements).select { |transaction| transaction.any?(WRITE) }
    assert writes.any?, "#{name} must write"
    writes.each { |transaction| assert_match LOCK, transaction.first, "#{name} must lock the household first" }
    assert_equal statements.grep(WRITE).size, writes.flatten.grep(WRITE).size, "#{name} must not write outside a transaction"
  end

  def capture_statements(&block)
    statements = []
    subscriber = ->(*, payload) { statements << payload[:sql].squish unless payload[:name] == "SCHEMA" }
    ActiveSupport::Notifications.subscribed(subscriber, "sql.active_record", &block)
    statements
  end

  # The statements inside each outermost savepoint, which stands for the
  # application's transaction within the test's own.
  def transactions(statements)
    depth = 0
    statements.each_with_object([]) do |sql, found|
      case sql
      when /\ASAVEPOINT/
        found << [] if depth.zero?
        depth += 1
      when /\A(RELEASE SAVEPOINT|ROLLBACK TO SAVEPOINT)/ then depth -= 1
      else found.last << sql if depth.positive?
      end
    end
  end
end
