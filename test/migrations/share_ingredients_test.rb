# frozen_string_literal: true

require "test_helper"
require Rails.root.join("db/migrate/20261217120000_create_schema").to_s
require Rails.root.join("db/migrate/20261221000000_share_ingredients").to_s

# Runs the migration against the schema before it, built in a PostgreSQL schema
# that the test's transaction rolls back.
class ShareIngredientsTest < ActiveSupport::TestCase
  setup do
    @connection = ActiveRecord::Base.lease_connection
    @search_path = @connection.schema_search_path
    @connection.execute("CREATE SCHEMA ingredient_migration")
    @connection.schema_search_path = "ingredient_migration"
    run_migration(CreateSchema)
    @now = "2026-12-01 00:00:00"
    insert(:households, id: "home", name: "Home")
    insert(:meals, id: "stew", household_id: "home", name: "Stew", normalized_name: "stew", servings: 1)
    @positions = 0
  end

  teardown do
    @connection.schema_search_path = @search_path
  end

  test "keeps each ingredient as an addition and leaves recipe rows as they were" do
    ingredient "rice", name: "Arroz Blanco", normalized_name: "arroz blanco", shopping_category: "pantry",
      buy_by: "weight", grams_per_piece: 5
    row "rice", "cup"
    rows = recipe_rows

    migrate

    assert_equal [["rice", "home", nil, "Arroz Blanco", "Arroz Blanco", "arroz blanco", "arroz blanco", "pantry", nil, nil]],
      @connection.select_rows("SELECT id, household_id, code, name_es, name_en, normalized_name_es, " \
        "normalized_name_en, shopping_category, grams_per_cup, grams_per_piece FROM ingredients")
    assert_equal rows, recipe_rows
  end

  test "keeps package answers, weights, and omissions, and gives nothing else a row" do
    ingredient "mayo", buy_by: "volume", package_size: 390, package_size_unit: "g", grams_per_ml: "0.866667"
    row "mayo", "package"
    ingredient "tuna", buy_by: "package", package_name: "can", package_size: 140, package_size_unit: "g"
    ingredient "oil", buy_by: "volume", package_size: 500, package_size_unit: "ml", package_name: "bottle"
    ingredient "flour", buy_by: "package", package_name: "bag"
    ingredient "apple", buy_by: "piece", package_size: 500, package_size_unit: "g", grams_per_piece: 180
    ingredient "lime", buy_by: "piece"
    ingredient "rice", buy_by: "weight"
    ingredient "salt", buy_by: "weight", omit_from_shopping_list: true
    ingredient "syrup", buy_by: "volume", grams_per_ml: "1.3"

    migrate

    assert_equal [
      ["apple", "home", nil, nil, nil, nil, nil, 180, false],
      ["mayo", "home", "package", "package", 390, "g", BigDecimal("208.00008"), nil, false],
      ["salt", "home", nil, nil, nil, nil, nil, nil, true],
      ["syrup", "home", nil, nil, nil, nil, 312, nil, false],
      ["tuna", "home", "package", "can", 140, "g", nil, nil, false]
    ], @connection.select_rows("SELECT ingredient_id, household_id, buy_by, package_name, package_size, " \
      "package_size_unit, grams_per_cup, grams_per_piece, omit_from_shopping_list FROM household_ingredients " \
      "ORDER BY ingredient_id")
  end

  test "deletes saved shopping lists, and cannot be reversed" do
    insert(:menus, id: "menu", household_id: "home", week_start: "2026-11-30", people_count: 1)
    insert(:shopping_lists, id: "list", menu_id: "menu", people_count: 1)
    insert(:shopping_list_items, id: "item", shopping_list_id: "list", name: "Salt", shopping_category: "pantry",
      status: "calculated")

    migrate

    assert_equal 0, @connection.select_value("SELECT count(*) FROM shopping_lists")
    assert_equal 0, @connection.select_value("SELECT count(*) FROM shopping_list_items")
    assert_raises(ActiveRecord::IrreversibleMigration) { run_migration(ShareIngredients, :down) }
  end

  test "stops without changing anything, naming each ingredient, household, and meals" do
    insert(:meals, id: "soup", household_id: "home", name: "Soup", normalized_name: "soup", servings: 1,
      archived_at: @now)
    ingredient "stock", buy_by: "package", package_name: "box"
    row "stock", "package", meal_id: "soup"
    ingredient "syrup", buy_by: "volume", grams_per_ml: 5000
    ingredient "onion", buy_by: "weight"
    row "onion", "piece"

    error = assert_raises(RuntimeError) { migrate }

    assert_includes error.message,
      "stock (ingredient stock, household home) is measured in packages but has no package contents; meals: Soup (archived)"
    assert_includes error.message, "syrup (ingredient syrup, household home) has a grams_per_ml too large"
    assert_not_includes error.message, "onion"
    assert @connection.column_exists?(:ingredients, :buy_by)
    assert_not @connection.table_exists?(:household_ingredients)
  end

  private

  def migrate = run_migration(ShareIngredients)

  def run_migration(migration, direction = :up)
    capture_io { migration.new.migrate(direction) }
  end

  def insert(table, **values)
    values = { created_at: @now, updated_at: @now }.merge(values) unless table == :meal_ingredients
    @connection.execute("INSERT INTO #{table} (#{values.keys.join(", ")}) " \
      "VALUES (#{values.values.map { |value| @connection.quote(value) }.join(", ")})")
  end

  def ingredient(id, **values)
    insert(:ingredients, **{ id: id, household_id: "home", name: id, normalized_name: id, buy_by: "weight" }.merge(values))
  end

  def row(ingredient_id, unit, meal_id: "stew")
    insert(:meal_ingredients, id: "row#{@positions += 1}", meal_id: meal_id, ingredient_id: ingredient_id,
      quantity_numerator: 1, quantity_denominator: 3, unit: unit, note: "chopped", position: @positions)
  end

  def recipe_rows = @connection.select_rows("SELECT * FROM meal_ingredients ORDER BY id")
end
