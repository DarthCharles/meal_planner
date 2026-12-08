require "test_helper"
require Rails.root.join("lib/recipe_book/export").to_s
require Rails.root.join("lib/recipe_book/review").to_s
require Rails.root.join("lib/recipe_book/import").to_s

# The export reads the schema before the reset, so these tests build a small
# database with that schema in a temporary file. The import loads the export
# into the test database.
class RecipeBookTest < ActiveSupport::TestCase
  class LegacyRecord < ActiveRecord::Base
    self.abstract_class = true
  end

  LEGACY_SCHEMA = <<~SQL
    CREATE TABLE schema_migrations (version varchar PRIMARY KEY);
    CREATE TABLE units (id integer PRIMARY KEY, code varchar, name varchar, dimension varchar, factor decimal(18,6));
    CREATE TABLE weekdays (id integer PRIMARY KEY, name varchar);
    CREATE TABLE meal_types (id integer PRIMARY KEY, description varchar, schedule_order integer);
    CREATE TABLE ingredients (id integer PRIMARY KEY, name varchar, normalized_name varchar, shopping_category varchar,
      created_at datetime(6), updated_at datetime(6));
    CREATE TABLE ingredient_shopping_profiles (id integer PRIMARY KEY, ingredient_id integer, mode varchar,
      shopping_unit_id integer, package_quantity decimal(18,6), package_unit_id integer);
    CREATE TABLE ingredient_measurement_references (id integer PRIMARY KEY, ingredient_id integer, kind varchar,
      quantity decimal(18,6), reference_quantity decimal(18,6), source varchar, description varchar, approximate boolean);
    CREATE TABLE meals (id integer PRIMARY KEY, name varchar, recipe_url varchar, description varchar, servings integer,
      created_at datetime(6), updated_at datetime(6));
    CREATE TABLE meal_meal_types (id integer PRIMARY KEY, meal_id integer, meal_type_id integer);
    CREATE TABLE meal_preferred_days (id integer PRIMARY KEY, meal_id integer, weekday_id integer);
    CREATE TABLE meal_ingredients (id integer PRIMARY KEY, meal_id integer, ingredient_id integer, quantity decimal(18,6),
      preparation_note varchar, position integer, unit_id integer);
    CREATE TABLE menus (id integer PRIMARY KEY, "from" datetime, "to" datetime, generation_notices json, people_count integer,
      created_at datetime(6), updated_at datetime(6));
    CREATE TABLE days (id integer PRIMARY KEY, menu_id integer, weekday_id integer);
    CREATE TABLE daily_meals (id integer PRIMARY KEY, day_id integer, meal_id integer, meal_type_id integer);
    CREATE TABLE shopping_lists (id integer PRIMARY KEY, menu_id integer, people_count integer, meals_without_ingredients json,
      created_at datetime(6), updated_at datetime(6));
    CREATE TABLE shopping_list_items (id integer PRIMARY KEY, shopping_list_id integer, ingredient_id integer, name varchar,
      shopping_category varchar, quantity varchar, unit varchar, presentation json, checked_at datetime(6),
      created_at datetime(6), updated_at datetime(6));
  SQL

  UNITS = [["g", "mass", 1], ["kg", "mass", 1000], ["ml", "volume", 1], ["l", "volume", 1000], ["teaspoon", "volume", 5],
    ["tablespoon", "volume", 15], ["cup", "volume", 240], ["piece", "count", 1], ["jar", "package", nil],
    ["bag", "package", nil], ["can", "package", nil], ["bottle", "package", nil], ["package", "package", nil]].freeze

  setup do
    @directory = Dir.mktmpdir("recipe-book")
    LegacyRecord.establish_connection(adapter: "sqlite3", database: File.join(@directory, "legacy.sqlite3"))
    @legacy = LegacyRecord.connection
    LEGACY_SCHEMA.split(";").map(&:strip).reject(&:empty?).each { |statement| @legacy.execute(statement) }
    seed_legacy_recipe_book
    @export_directory = File.join(@directory, "export")
  end

  # After the test transaction ends, which also releases the legacy connection.
  def after_teardown
    super
    LegacyRecord.remove_connection
    FileUtils.remove_entry(@directory)
  end

  test "export uses export-local keys, Monday-first weekdays, codes, and stored quantities" do
    counts = export
    data = JSON.parse(File.read(File.join(@export_directory, "recipe-book.json")))

    rice = data["meals"].find { |meal| meal["key"] == "meal-1" }
    assert_equal [%w[lunch], [5]], rice.values_at("meal_types", "preferred_weekdays")
    assert_equal [["ingredient-1", "0.333333", "piece", ""], ["ingredient-2", "200", "g", nil]],
      rice["rows"].first(2).map { |row| row.values_at("ingredient", "quantity", "unit", "note") }
    assert_equal "piece", data["ingredients"].find { |i| i["key"] == "ingredient-1" }.dig("shopping_profile", "shopping_unit")

    menu = data["menus"].find { |m| m["key"] == "menu-1" }
    assert_equal "2026-11-30", menu["week_start"]
    assert_equal({ "weekday" => 1, "meal_type" => "lunch", "meal" => "meal-1" }, menu["slots"].first)
    assert data["shopping_lists"].sole["items"].first["checked_at"].start_with?("2026-12-01 10:00:00")

    assert counts["tables"].all? { |_table, count| count["database"] == count["exported"] }
    assert_equal 8, counts.dig("tables", "meal_ingredients", "exported")
    assert File.exist?(File.join(@export_directory, "development.sqlite3"))

    error = assert_raises(RecipeBook::Export::Error) { export }
    assert_match "FORCE=1", error.message
    assert RecipeBook::Export.new(directory: @export_directory, connection: @legacy, force: true).call
  end

  test "review lists conversion gaps and pre-selects only safe cleanup" do
    export
    review = RecipeBook::Review.new(directory: @export_directory)
    data = JSON.parse(File.read(File.join(@export_directory, "recipe-book.json")))
    rice = data["ingredients"].find { |i| i["name"] == "Rice" }
    onion = data["ingredients"].find { |i| i["name"] == "Onion" }
    assert_equal "weight", review.planned_buy_by(rice)
    assert_equal "density (g per ml)", review.missing_equivalence(rice, "cup")
    assert_nil review.missing_equivalence(onion, "g")

    assert review.call
    report = File.read(review.review_path)
    assert_match "Bean toast", report[/## Near-duplicate meals.*?\n## /m]
    cleanup = JSON.parse(File.read(review.cleanup_path))
    assert_equal [["ingredient-8"], ["meal-3"], ["menu-2"], nil],
      [cleanup.dig("ingredients", "delete"), cleanup.dig("meals", "clear_instructions"), cleanup.dig("menus", "exclude"),
        cleanup["default_people_count"]]

    File.write(review.cleanup_path, "{}")
    refute review.call
    assert_equal "{}", File.read(review.cleanup_path)
  end

  test "import applies the cleanup and maps buying, quantities, menus, and lists to the new schema" do
    export
    write_cleanup
    import = RecipeBook::Import.new(directory: @export_directory)
    counts = import.call

    assert_equal({ "ingredients" => 8, "meals" => 4, "meal_meal_types" => 4, "meal_preferred_weekdays" => 1,
      "meal_ingredients" => 8, "menus" => 1, "menu_slots" => 3, "shopping_lists" => 1, "shopping_list_items" => 3,
      "archived meals" => 1 }, counts)
    assert_equal ["ingredient-9 (Oregano) has no rows and no shopping profile: buy_by set to piece"], import.warnings
    assert_equal 2, HouseholdSetting.current.default_people_count

    buying = Ingredient.by_name.to_h do |ingredient|
      [ingredient.name, ingredient.slice(:buy_by, :package_name, :package_size, :package_size_unit, :grams_per_piece,
        :grams_per_ml, :shopping_category).values.map { |value| value.is_a?(BigDecimal) ? Quantity.decimal_text(value) : value }]
    end
    assert_equal({
      "White rice" => ["weight", nil, nil, nil, nil, "0.85", "uncategorized"],
      "Tuna" => ["package", "can", "140", "g", nil, nil, "pantry"],
      "Onion" => ["piece", nil, nil, nil, "148", nil, "produce"],
      "Red onion" => ["piece", nil, nil, nil, nil, nil, "produce"],
      "Refried beans" => ["volume", nil, nil, nil, nil, nil, "pantry"],
      "Milk" => ["volume", nil, nil, nil, nil, nil, "dairy_eggs"],
      "Mayonnaise" => ["package", "jar", "390", "g", nil, "0.866667", "pantry"],
      "Oregano" => ["piece", nil, nil, nil, nil, nil, "uncategorized"]
    }, buying)

    meals = Meal.preload(*Meal::RECIPE_DETAILS)
    rice, tacos = ["Red rice", "Tuna tacos"].map { |name| meals.find_by!(name: name) }
    archived = meals.archived.sole
    bean_toast = meals.active.find_by!(name: "Bean toast")
    assert_equal [["Red rice", [5], nil], ["Tuna tacos", [], nil]], [rice, tacos].map { |meal| [meal.name, meal.preferred_weekdays, meal.recipe_url] }
    assert_equal [["Onion", "1/3", "piece", nil], ["White rice", "200", "g", nil], ["White rice", "1", "cup", nil]],
      rows(rice)
    assert_equal [["Tuna", "1", "package", nil], ["Mayonnaise", "2", "tablespoon", nil], ["Red onion", "0.5", "piece", "chopped"]],
      rows(tacos)
    assert_equal [true, nil, false], [archived.archived?, archived.instructions, bean_toast.archived?]
    assert_equal [["Refried beans", "2", "tablespoon", nil]], rows(archived)

    menu = Menu.sole
    assert_equal [Date.new(2026, 11, 30), 2], [menu.week_start, menu.people_count]
    assert_equal [[1, "lunch", rice.id], [1, "dinner", tacos.id], [2, "breakfast", archived.id]],
      menu.slots.map { |slot| [slot.weekday, slot.meal_type, slot.meal_id] }.sort_by { |weekday, type| [weekday, MealType.position(type)] }

    list = menu.shopping_list
    assert_equal [1, ""], [list.version, list.source_digest]
    items = list.items.order(:created_at).map do |item|
      [item.name, item.ingredient&.name, Quantity.decimal_text(item.quantity), item.unit, item.package_name, item.checked?,
        Quantity.decimal_text(item.checked_quantity)]
    end
    assert_equal [["Onion", "Onion", "1", "piece", nil, true, "1"], ["Refried beans", "Refried beans", "60", "ml", nil, false, nil],
      ["Beans", nil, "20", "ml", nil, false, nil]], items.first(3)
  end

  test "import refuses a mismatched cleanup, a missing people count, unknown keys, and a filled database" do
    export
    write_cleanup(export_sha256: "0" * 64)
    assert_match "export_sha256", assert_raises(RecipeBook::Import::Error) { import }.message
    write_cleanup(default_people_count: nil)
    assert_match "default_people_count", assert_raises(RecipeBook::Import::Error) { import }.message
    write_cleanup(rows: { "delete" => ["row-999"] })
    assert_match "row-999", assert_raises(RecipeBook::Import::Error) { import }.message
    write_cleanup(ingredients: { "delete" => ["ingredient-2"] })
    assert_match "used by recipe rows", assert_raises(RecipeBook::Import::Error) { import }.message

    write_cleanup
    create_meal("Existing", :lunch)
    assert_match "not empty", assert_raises(RecipeBook::Import::Error) { import }.message
  end

  private

  def export = RecipeBook::Export.new(directory: @export_directory, connection: @legacy).call

  def import = RecipeBook::Import.new(directory: @export_directory).call

  def rows(meal)
    meal.meal_ingredients.map { |row| [row.ingredient.name, Quantity.format(row.quantity), row.unit, row.note] }
  end

  def write_cleanup(**overrides)
    sha = Digest::SHA256.file(File.join(@export_directory, "recipe-book.json")).hexdigest
    cleanup = {
      "export_sha256" => sha,
      "default_people_count" => 2,
      "ingredients" => {
        "create" => { "new-red-onion" => { "name" => "Red onion", "shopping_category" => "produce", "buy_by" => "piece" } },
        "delete" => ["ingredient-8"], "merge" => { "ingredient-6" => "ingredient-7" },
        "rename" => { "ingredient-2" => "White rice" }, "category" => { "ingredient-7" => "pantry" },
        "equivalences" => { "ingredient-2" => { "grams_per_ml" => "0.85" } }
      },
      "meals" => { "archive" => ["meal-3"], "clear_instructions" => ["meal-3"] },
      "rows" => { "update" => { "row-6" => { "quantity" => "½", "unit" => "piece", "ingredient" => "new-red-onion" } } },
      "menus" => { "exclude" => ["menu-2"] }
    }
    overrides.each { |key, value| cleanup[key.to_s] = value.is_a?(Hash) ? cleanup.fetch(key.to_s, {}).merge(value) : value }
    File.write(File.join(@export_directory, "cleanup.json"), JSON.generate(cleanup))
  end

  def insert(table, *rows)
    rows.each do |values|
      @legacy.execute("INSERT INTO #{table} VALUES (#{values.map { |value| @legacy.quote(value) }.join(", ")})")
    end
  end

  def seed_legacy_recipe_book
    stamp = "2026-11-20 12:00:00.000000"
    insert "schema_migrations", ["20261204120000"]
    insert "units", *UNITS.each_with_index.map { |(code, dimension, factor), index| [index + 1, code, code, dimension, factor] }
    unit = UNITS.each_with_index.to_h { |(code, _), index| [code, index + 1] }
    insert "weekdays", *%w[sunday monday tuesday wednesday thursday friday saturday].each_with_index.map { |name, index| [index + 1, name] }
    insert "meal_types", [1, "breakfast", 10], [2, "lunch", 20], [3, "dinner", 30]
    insert "ingredients",
      [1, "Onion", "onion", "produce", stamp, stamp], [2, "Rice", "rice", "uncategorized", stamp, stamp],
      [3, "Tuna", "tuna", "pantry", stamp, stamp], [4, "Mayonnaise", "mayonnaise", "pantry", stamp, stamp],
      [5, "Milk", "milk", "dairy_eggs", stamp, stamp], [6, "Beans", "beans", "pantry", stamp, stamp],
      [7, "Refried beans", "refried beans", "uncategorized", stamp, stamp],
      [8, "Postman tuna", "postman tuna", "uncategorized", stamp, stamp], [9, "Oregano", "oregano", "uncategorized", stamp, stamp]
    insert "ingredient_shopping_profiles",
      [1, 1, "piece", unit["piece"], nil, nil], [2, 3, "package", unit["can"], 140, unit["g"]],
      [3, 4, "package", unit["jar"], 390, unit["g"]], [4, 5, "bulk", unit["l"], nil, nil]
    insert "ingredient_measurement_references",
      [1, 1, "piece_weight", 148, 1, "Reference", "One onion", 1], [2, 4, "density", 13, 15, "Label", "One tablespoon", 1]
    insert "meals",
      [1, "Red rice", "", "Cook the rice.", 4, stamp, stamp], [2, "Tuna tacos", "", "Mix.", 2, stamp, stamp],
      [3, "Bean toast", "", "w", 1, stamp, stamp], [4, "Bean toast", "", "Toast the bread.", 1, stamp, stamp]
    insert "meal_meal_types", [1, 1, 2], [2, 2, 3], [3, 3, 1], [4, 4, 1]
    insert "meal_preferred_days", [1, 1, 6], *(1..7).map { |weekday| [weekday + 1, 2, weekday] }
    insert "meal_ingredients",
      [1, 1, 1, 0.333333, "", 0, unit["piece"]], [2, 1, 2, 200, nil, 1, unit["g"]], [3, 1, 2, 1, nil, 2, unit["cup"]],
      [4, 2, 3, 1, nil, 0, unit["can"]], [5, 2, 4, 2, nil, 1, unit["tablespoon"]], [6, 2, 1, 0.5, "chopped", 2, unit["g"]],
      [7, 3, 6, 2, nil, 0, unit["tablespoon"]], [8, 4, 7, 1, nil, 0, unit["tablespoon"]]
    insert "menus", [1, "2026-11-30 00:00:00", "2026-12-06 23:59:59", "[]", 2, stamp, stamp],
      [2, "2025-03-01 00:00:00", "2025-03-07 23:59:59", "[]", 1, stamp, stamp]
    insert "days", [1, 1, 2], [2, 1, 3], [3, 2, 2]
    insert "daily_meals", [1, 1, 1, 2], [2, 1, 2, 3], [3, 2, 3, 1], [4, 3, 4, 1]
    insert "shopping_lists", [1, 1, 2, "[]", stamp, stamp]
    insert "shopping_list_items",
      [1, 1, 1, "Onion", "produce", "1", "piece", nil, "2026-12-01 10:00:00.000000", stamp, "2026-12-01 10:00:01.000000"],
      [2, 1, 7, "Refried beans", "pantry", "60.0", "ml", nil, nil, "2026-11-20 12:00:01.000000", stamp],
      [3, 1, 6, "Beans", "pantry", "20.0", "ml", nil, nil, "2026-11-20 12:00:02.000000", stamp]
  end
end
