require "test_helper"
require Rails.root.join("lib/recipe_book/export").to_s
require Rails.root.join("lib/recipe_book/review").to_s

class RecipeBookTest < ActiveSupport::TestCase
  setup do
    @directory = Dir.mktmpdir("recipe-book")
    Unit::DEFAULTS.each { |code, name| Unit.find_or_create_by!(code: code, name: name) }
    %w[sunday monday tuesday wednesday thursday friday saturday].each { |name| Weekday.find_or_create_by!(name: name) }
    @lunch = MealType.find_or_create_by!(description: "lunch") { |type| type.schedule_order = 20 }
    @dinner = MealType.find_or_create_by!(description: "dinner") { |type| type.schedule_order = 30 }

    @onion = Ingredient.create!(name: "Cebolla", shopping_category: "produce")
    @onion.create_shopping_profile!(mode: "piece", shopping_unit: unit("piece"))
    @rice = Ingredient.create!(name: "Arroz")
    @meal = Meal.create!(name: "Arroz rojo", description: "Cook the rice.", servings: 4, recipe_url: "",
      meal_types: [@lunch], preferred_days: %w[friday])
    @meal.meal_ingredients.create!(ingredient: @onion, quantity: BigDecimal("0.333333"), unit: unit("piece"), preparation_note: "", position: 0)
    @meal.meal_ingredients.create!(ingredient: @rice, quantity: 200, unit: unit("g"), position: 1)
    @meal.meal_ingredients.create!(ingredient: @rice, quantity: 1, unit: unit("cup"), position: 2)

    @menu = Menu.create!(from: Time.utc(2026, 11, 30), to: Time.utc(2026, 12, 6, 23, 59, 59), people_count: 2)
    @menu.days.create!(weekday: Weekday.find_by!(name: "monday")).daily_meals.create!(meal: @meal, meal_type: @lunch)
    list = ShoppingList.create!(menu: @menu, from: @menu.from, to: @menu.to, people_count: 2)
    list.items.create!(ingredient_id: @onion.id, name: "Cebolla", shopping_category: "produce", quantity: "1", unit: "piece",
      checked_at: Time.utc(2026, 12, 1, 10))
  end

  teardown { FileUtils.remove_entry(@directory) }

  test "export uses export-local keys, Monday-first weekdays, codes, and stored quantities" do
    counts = RecipeBook::Export.new(directory: @directory).call
    data = JSON.parse(File.read(File.join(@directory, "recipe-book.json")))

    meal = data["meals"].find { |m| m["key"] == "meal-#{@meal.id}" }
    assert_equal %w[lunch], meal["meal_types"]
    assert_equal [5], meal["preferred_weekdays"]
    assert_equal [["ingredient-#{@onion.id}", "0.333333", "piece", ""], ["ingredient-#{@rice.id}", "200", "g", nil]],
      meal["rows"].first(2).map { |row| row.values_at("ingredient", "quantity", "unit", "note") }

    onion = data["ingredients"].find { |i| i["key"] == "ingredient-#{@onion.id}" }
    assert_equal "piece", onion.dig("shopping_profile", "shopping_unit")

    menu = data["menus"].find { |m| m["key"] == "menu-#{@menu.id}" }
    assert_equal "2026-11-30", menu["week_start"]
    assert_equal [{ "weekday" => 1, "meal_type" => "lunch", "meal" => "meal-#{@meal.id}" }], menu["slots"]

    list = data["shopping_lists"].sole
    assert_equal "menu-#{@menu.id}", list["menu"]
    assert list["items"].sole["checked_at"].start_with?("2026-12-01 10:00:00")

    assert counts["tables"].all? { |_table, count| count["database"] == count["exported"] }
    assert_equal 3, counts.dig("tables", "meal_ingredients", "exported")
    assert File.exist?(File.join(@directory, "counts.json"))
    assert File.exist?(File.join(@directory, "development.sqlite3"))
  end

  test "export refuses to replace an existing export unless forced" do
    RecipeBook::Export.new(directory: @directory).call
    error = assert_raises(RecipeBook::Export::Error) { RecipeBook::Export.new(directory: @directory).call }
    assert_match "FORCE=1", error.message
    assert RecipeBook::Export.new(directory: @directory, force: true).call
  end

  test "review lists conversion gaps and pre-selects only safe cleanup" do
    Ingredient.create!(name: "Postman tuna")
    Meal.create!(name: "Arroz Rojo", description: "w", servings: 1, meal_types: [@dinner])
    Menu.create!(from: Time.utc(2025, 3, 1), to: Time.utc(2025, 3, 7), people_count: 1)
    RecipeBook::Export.new(directory: @directory).call

    review = RecipeBook::Review.new(directory: @directory)
    data = JSON.parse(File.read(File.join(@directory, "recipe-book.json")))
    rice = data["ingredients"].find { |i| i["name"] == "Arroz" }
    onion = data["ingredients"].find { |i| i["name"] == "Cebolla" }
    assert_equal "weight", review.planned_buy_by(rice)
    assert_equal "density (g per ml)", review.missing_equivalence(rice, "cup")
    assert_nil review.missing_equivalence(onion, "piece")
    assert_equal "piece weight", review.missing_equivalence(onion, "g")
    rice_by_bag = rice.merge("shopping_profile" => { "mode" => "package", "shopping_unit" => "bag", "package_quantity" => "1", "package_unit" => "kg" })
    assert_equal "density (g per ml)", review.missing_equivalence(rice_by_bag, "cup")
    assert_nil review.missing_equivalence(rice_by_bag, "g")

    assert review.call
    report = File.read(review.review_path)
    assert_match "Arroz Rojo", report[/## Near-duplicate meals.*?\n## /m]
    assert_match "row-", report[/## Rows that cannot convert.*?\n## /m]

    cleanup = JSON.parse(File.read(review.cleanup_path))
    assert_equal [data["ingredients"].find { |i| i["name"] == "Postman tuna" }["key"]], cleanup["ingredients"]["delete"]
    assert_equal [data["meals"].find { |m| m["description"] == "w" }["key"]], cleanup["meals"]["clear_instructions"]
    assert_equal [data["menus"].find { |m| m["week_start"] == "2025-03-01" }["key"]], cleanup["menus"]["exclude"]
    assert_nil cleanup["default_people_count"]

    File.write(review.cleanup_path, "{}")
    refute review.call
    assert_equal "{}", File.read(review.cleanup_path)
  end

  private

  def unit(code) = Unit.find_by!(code: code)
end
