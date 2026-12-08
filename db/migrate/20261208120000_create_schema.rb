# The whole schema in one migration (D1). Codes are checked against the Ruby
# catalogs (Unit, MealType, ShoppingCategory, Weekday, Ingredient); the lists
# below repeat them so the migration does not depend on application code.
class CreateSchema < ActiveRecord::Migration[8.1]
  MEAL_TYPES = "'breakfast', 'lunch', 'dinner'"
  RECIPE_UNITS = "'g', 'kg', 'ml', 'l', 'teaspoon', 'tablespoon', 'cup', 'piece', 'package'"
  SHOPPING_CATEGORIES = "'produce', 'meat', 'deli', 'dairy_eggs', 'bakery_tortillas', 'pantry', 'frozen', 'uncategorized'"
  BUY_BY = "'piece', 'weight', 'volume', 'package'"
  PACKAGE_NAMES = "'jar', 'can', 'bag', 'bottle', 'box', 'package'"
  BASE_UNITS = "'g', 'ml', 'piece'"
  SHOPPING_UNITS = "'g', 'kg', 'ml', 'l', 'piece', 'package'"
  QUANTITY_MAXIMUM = 1_000_000

  def change
    create_table :meals, id: :string do |t|
      t.string :name, null: false
      t.string :normalized_name, null: false
      t.text :instructions
      t.string :recipe_url
      t.integer :servings, null: false
      t.datetime :archived_at
      t.timestamps

      t.index :normalized_name, unique: true, where: "archived_at IS NULL"
      t.check_constraint "length(trim(name)) BETWEEN 1 AND 120", name: "meals_name_length"
      t.check_constraint "instructions IS NULL OR trim(instructions) <> ''", name: "meals_instructions_not_blank"
      t.check_constraint "recipe_url IS NULL OR ((recipe_url LIKE 'http://_%' OR recipe_url LIKE 'https://_%') " \
        "AND length(recipe_url) <= 2048)", name: "meals_recipe_url_http"
      t.check_constraint "typeof(servings) = 'integer' AND servings BETWEEN 1 AND 100", name: "meals_servings_range"
    end

    create_table :meal_meal_types, primary_key: %i[meal_id meal_type] do |t|
      t.references :meal, type: :string, null: false, index: false, foreign_key: { on_delete: :cascade }
      t.string :meal_type, null: false

      t.check_constraint "meal_type IN (#{MEAL_TYPES})", name: "meal_meal_types_known_type"
    end

    create_table :meal_preferred_weekdays, primary_key: %i[meal_id weekday] do |t|
      t.references :meal, type: :string, null: false, index: false, foreign_key: { on_delete: :cascade }
      t.integer :weekday, null: false

      t.check_constraint "typeof(weekday) = 'integer' AND weekday BETWEEN 1 AND 7", name: "meal_preferred_weekdays_range"
    end

    create_table :ingredients, id: :string do |t|
      t.string :name, null: false
      t.string :normalized_name, null: false, index: { unique: true }
      t.string :shopping_category, null: false, default: "uncategorized"
      t.string :buy_by, null: false
      t.string :package_name
      t.decimal :package_size, precision: 18, scale: 6
      t.string :package_size_unit
      t.decimal :grams_per_piece, precision: 18, scale: 6
      t.decimal :grams_per_ml, precision: 18, scale: 6
      t.boolean :omit_from_shopping_list, null: false, default: false
      t.timestamps

      t.check_constraint "length(trim(name)) > 0", name: "ingredients_name_present"
      t.check_constraint "shopping_category IN (#{SHOPPING_CATEGORIES})", name: "ingredients_known_shopping_category"
      t.check_constraint "buy_by IN (#{BUY_BY})", name: "ingredients_known_buy_by"
      t.check_constraint "package_name IS NULL OR package_name IN (#{PACKAGE_NAMES})", name: "ingredients_known_package_name"
      t.check_constraint "buy_by <> 'package' OR package_name IS NOT NULL", name: "ingredients_package_named"
      t.check_constraint "(package_size IS NULL) = (package_size_unit IS NULL)", name: "ingredients_package_size_pair"
      t.check_constraint "package_size_unit IS NULL OR package_size_unit IN (#{BASE_UNITS})",
        name: "ingredients_known_package_size_unit"
      t.check_constraint "package_size IS NULL OR (package_size > 0 AND package_size <= #{QUANTITY_MAXIMUM})",
        name: "ingredients_package_size_range"
      t.check_constraint "grams_per_piece IS NULL OR (grams_per_piece > 0 AND grams_per_piece <= #{QUANTITY_MAXIMUM})",
        name: "ingredients_grams_per_piece_range"
      t.check_constraint "grams_per_ml IS NULL OR (grams_per_ml > 0 AND grams_per_ml <= #{QUANTITY_MAXIMUM})",
        name: "ingredients_grams_per_ml_range"
    end

    create_table :meal_ingredients, id: :string do |t|
      t.references :meal, type: :string, null: false, index: false, foreign_key: { on_delete: :cascade }
      t.references :ingredient, type: :string, null: false, foreign_key: { on_delete: :restrict }
      t.integer :quantity_numerator, null: false
      t.integer :quantity_denominator, null: false
      t.string :unit, null: false
      t.string :note
      t.integer :position, null: false

      t.index %i[meal_id position], unique: true
      t.check_constraint "typeof(quantity_numerator) = 'integer' AND typeof(quantity_denominator) = 'integer' " \
        "AND quantity_numerator > 0 AND quantity_denominator > 0 " \
        "AND quantity_numerator <= #{QUANTITY_MAXIMUM} * quantity_denominator", name: "meal_ingredients_quantity_range"
      t.check_constraint "unit IN (#{RECIPE_UNITS})", name: "meal_ingredients_known_unit"
      t.check_constraint "note IS NULL OR trim(note) <> ''", name: "meal_ingredients_note_not_blank"
      t.check_constraint "typeof(position) = 'integer' AND position >= 0", name: "meal_ingredients_position_range"
    end

    create_table :menus, id: :string do |t|
      t.date :week_start, null: false, index: { unique: true }
      t.integer :people_count, null: false
      t.timestamps

      t.check_constraint "strftime('%w', week_start) = '1'", name: "menus_week_starts_monday"
      t.check_constraint "typeof(people_count) = 'integer' AND people_count BETWEEN 1 AND 100",
        name: "menus_people_count_range"
    end

    create_table :menu_slots, id: :string do |t|
      t.references :menu, type: :string, null: false, index: false, foreign_key: { on_delete: :cascade }
      t.integer :weekday, null: false
      t.string :meal_type, null: false
      t.references :meal, type: :string, null: false, foreign_key: { on_delete: :restrict }

      t.index %i[menu_id weekday meal_type], unique: true
      t.index %i[menu_id weekday meal_id], unique: true
      t.check_constraint "typeof(weekday) = 'integer' AND weekday BETWEEN 1 AND 7", name: "menu_slots_weekday_range"
      t.check_constraint "meal_type IN (#{MEAL_TYPES})", name: "menu_slots_known_meal_type"
    end

    create_table :shopping_lists, id: :string do |t|
      t.references :menu, type: :string, null: false, index: { unique: true }, foreign_key: { on_delete: :cascade }
      t.integer :people_count, null: false
      t.json :meals_without_ingredients, null: false, default: []
      t.integer :version, null: false, default: 1
      t.string :source_digest, null: false, default: ""
      t.datetime :refreshed_at
      t.timestamps

      t.check_constraint "typeof(people_count) = 'integer' AND people_count BETWEEN 1 AND 100",
        name: "shopping_lists_people_count_range"
      t.check_constraint "json_type(meals_without_ingredients) = 'array'", name: "shopping_lists_missing_meals_array"
      t.check_constraint "typeof(version) = 'integer' AND version > 0", name: "shopping_lists_version_positive"
    end

    create_table :shopping_list_items, id: :string do |t|
      t.references :shopping_list, type: :string, null: false, index: false, foreign_key: { on_delete: :cascade }
      t.references :ingredient, type: :string, index: true, foreign_key: { on_delete: :nullify }
      t.string :name, null: false
      t.string :shopping_category, null: false
      t.decimal :quantity, precision: 18, scale: 3
      t.string :unit
      t.string :package_name
      t.decimal :needed_quantity, precision: 18, scale: 3
      t.string :needed_unit
      t.json :leftovers, null: false, default: []
      t.string :status, null: false
      t.string :missing_equivalence
      t.json :meal_ids, null: false, default: []
      t.boolean :in_menu, null: false, default: true
      t.datetime :checked_at
      t.decimal :checked_quantity, precision: 18, scale: 3
      t.string :checked_unit
      t.timestamps

      t.index %i[shopping_list_id ingredient_id], unique: true, where: "ingredient_id IS NOT NULL",
        name: "index_shopping_list_items_on_list_and_ingredient"
      t.check_constraint "shopping_category IN (#{SHOPPING_CATEGORIES})", name: "shopping_list_items_known_shopping_category"
      t.check_constraint "(quantity IS NULL) = (unit IS NULL)", name: "shopping_list_items_quantity_unit_pair"
      t.check_constraint "(needed_quantity IS NULL) = (needed_unit IS NULL)", name: "shopping_list_items_needed_unit_pair"
      t.check_constraint "(checked_quantity IS NULL) = (checked_unit IS NULL)", name: "shopping_list_items_checked_unit_pair"
      t.check_constraint "unit IS NULL OR unit IN (#{SHOPPING_UNITS})", name: "shopping_list_items_known_unit"
      t.check_constraint "status IN ('calculated', 'approximate', 'partial')", name: "shopping_list_items_known_status"
      t.check_constraint "missing_equivalence IS NULL OR missing_equivalence IN ('grams_per_piece', 'grams_per_ml', 'package_size')",
        name: "shopping_list_items_known_missing_equivalence"
      t.check_constraint "json_type(leftovers) = 'array' AND json_type(meal_ids) = 'array'",
        name: "shopping_list_items_json_arrays"
    end

    create_table :household_settings, id: :string do |t|
      t.integer :default_people_count, null: false, default: 1
      t.timestamps

      t.check_constraint "typeof(default_people_count) = 'integer' AND default_people_count BETWEEN 1 AND 100",
        name: "household_settings_default_people_count_range"
    end
  end
end
