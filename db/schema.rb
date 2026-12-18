# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_17_120000) do
  create_table "household_settings", id: :string, force: :cascade do |t|
    t.integer "default_people_count", default: 1, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "household_id", null: false
    t.index ["household_id"], name: "index_household_settings_on_household_id", unique: true
    t.check_constraint "typeof(default_people_count) = 'integer' AND default_people_count BETWEEN 1 AND 100", name: "household_settings_default_people_count_range"
  end

  create_table "households", id: :string, force: :cascade do |t|
    t.string "name", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.datetime "deleted_at"
    t.check_constraint "length(trim(name)) > 0", name: "households_name_present"
  end

  create_table "ingredients", id: :string, force: :cascade do |t|
    t.string "name", null: false
    t.string "normalized_name", null: false
    t.string "shopping_category", default: "uncategorized", null: false
    t.string "buy_by", null: false
    t.string "package_name"
    t.decimal "package_size", precision: 18, scale: 6
    t.string "package_size_unit"
    t.decimal "grams_per_piece", precision: 18, scale: 6
    t.decimal "grams_per_ml", precision: 18, scale: 6
    t.boolean "omit_from_shopping_list", default: false, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "household_id", null: false
    t.index ["household_id", "normalized_name"], name: "index_ingredients_on_household_id_and_normalized_name", unique: true
    t.check_constraint "(package_size IS NULL) = (package_size_unit IS NULL)", name: "ingredients_package_size_pair"
    t.check_constraint "buy_by <> 'package' OR package_name IS NOT NULL", name: "ingredients_package_named"
    t.check_constraint "buy_by IN ('piece', 'weight', 'volume', 'package')", name: "ingredients_known_buy_by"
    t.check_constraint "grams_per_ml IS NULL OR (grams_per_ml > 0 AND grams_per_ml <= 1000000)", name: "ingredients_grams_per_ml_range"
    t.check_constraint "grams_per_piece IS NULL OR (grams_per_piece > 0 AND grams_per_piece <= 1000000)", name: "ingredients_grams_per_piece_range"
    t.check_constraint "length(trim(name)) > 0", name: "ingredients_name_present"
    t.check_constraint "package_name IS NULL OR package_name IN ('jar', 'can', 'bag', 'bottle', 'box', 'package')", name: "ingredients_known_package_name"
    t.check_constraint "package_size IS NULL OR (package_size > 0 AND package_size <= 1000000)", name: "ingredients_package_size_range"
    t.check_constraint "package_size_unit IS NULL OR package_size_unit IN ('g', 'ml', 'piece')", name: "ingredients_known_package_size_unit"
    t.check_constraint "shopping_category IN ('produce', 'meat', 'deli', 'dairy_eggs', 'bakery_tortillas', 'pantry', 'frozen', 'uncategorized')", name: "ingredients_known_shopping_category"
  end

  create_table "meal_ingredients", id: :string, force: :cascade do |t|
    t.string "meal_id", null: false
    t.string "ingredient_id", null: false
    t.integer "quantity_numerator", null: false
    t.integer "quantity_denominator", null: false
    t.string "unit", null: false
    t.string "note"
    t.integer "position", null: false
    t.index ["ingredient_id"], name: "index_meal_ingredients_on_ingredient_id"
    t.index ["meal_id", "position"], name: "index_meal_ingredients_on_meal_id_and_position", unique: true
    t.check_constraint "note IS NULL OR trim(note) <> ''", name: "meal_ingredients_note_not_blank"
    t.check_constraint "typeof(position) = 'integer' AND position >= 0", name: "meal_ingredients_position_range"
    t.check_constraint "typeof(quantity_numerator) = 'integer' AND typeof(quantity_denominator) = 'integer' AND quantity_numerator > 0 AND quantity_denominator > 0 AND quantity_numerator <= 1000000 * quantity_denominator", name: "meal_ingredients_quantity_range"
    t.check_constraint "unit IN ('g', 'kg', 'ml', 'l', 'teaspoon', 'tablespoon', 'cup', 'piece', 'package')", name: "meal_ingredients_known_unit"
  end

  create_table "meal_meal_types", primary_key: ["meal_id", "meal_type"], force: :cascade do |t|
    t.string "meal_id", null: false
    t.string "meal_type", null: false
    t.check_constraint "meal_type IN ('breakfast', 'lunch', 'dinner')", name: "meal_meal_types_known_type"
  end

  create_table "meal_preferred_weekdays", primary_key: ["meal_id", "weekday"], force: :cascade do |t|
    t.string "meal_id", null: false
    t.integer "weekday", null: false
    t.check_constraint "typeof(weekday) = 'integer' AND weekday BETWEEN 1 AND 7", name: "meal_preferred_weekdays_range"
  end

  create_table "meals", id: :string, force: :cascade do |t|
    t.string "name", null: false
    t.string "normalized_name", null: false
    t.text "instructions"
    t.string "recipe_url"
    t.integer "servings", null: false
    t.datetime "archived_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "household_id", null: false
    t.index ["household_id", "normalized_name"], name: "index_meals_on_household_id_and_normalized_name", unique: true, where: "archived_at IS NULL"
    t.check_constraint "instructions IS NULL OR trim(instructions) <> ''", name: "meals_instructions_not_blank"
    t.check_constraint "length(trim(name)) BETWEEN 1 AND 120", name: "meals_name_length"
    t.check_constraint "recipe_url IS NULL OR ((recipe_url LIKE 'http://_%' OR recipe_url LIKE 'https://_%') AND length(recipe_url) <= 2048)", name: "meals_recipe_url_http"
    t.check_constraint "typeof(servings) = 'integer' AND servings BETWEEN 1 AND 100", name: "meals_servings_range"
  end

  create_table "memberships", id: :string, force: :cascade do |t|
    t.string "household_id", null: false
    t.string "user_id", null: false
    t.string "role", null: false
    t.datetime "joined_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.datetime "deleted_at"
    t.index ["household_id"], name: "index_memberships_on_household_id"
    t.index ["household_id"], name: "index_memberships_on_one_owner", unique: true, where: "role = 'owner'"
    t.index ["user_id"], name: "index_memberships_on_user_id", unique: true
    t.check_constraint "role IN ('owner', 'member')", name: "memberships_known_role"
  end

  create_table "menu_slots", id: :string, force: :cascade do |t|
    t.string "menu_id", null: false
    t.integer "weekday", null: false
    t.string "meal_type", null: false
    t.string "meal_id", null: false
    t.index ["meal_id"], name: "index_menu_slots_on_meal_id"
    t.index ["menu_id", "weekday", "meal_id"], name: "index_menu_slots_on_menu_id_and_weekday_and_meal_id", unique: true
    t.index ["menu_id", "weekday", "meal_type"], name: "index_menu_slots_on_menu_id_and_weekday_and_meal_type", unique: true
    t.check_constraint "meal_type IN ('breakfast', 'lunch', 'dinner')", name: "menu_slots_known_meal_type"
    t.check_constraint "typeof(weekday) = 'integer' AND weekday BETWEEN 1 AND 7", name: "menu_slots_weekday_range"
  end

  create_table "menus", id: :string, force: :cascade do |t|
    t.date "week_start", null: false
    t.integer "people_count", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "household_id", null: false
    t.index ["household_id", "week_start"], name: "index_menus_on_household_id_and_week_start", unique: true
    t.check_constraint "strftime('%w', week_start) = '1'", name: "menus_week_starts_monday"
    t.check_constraint "typeof(people_count) = 'integer' AND people_count BETWEEN 1 AND 100", name: "menus_people_count_range"
  end

  create_table "realtime_tickets", id: :string, force: :cascade do |t|
    t.string "membership_id", null: false
    t.string "digest", null: false
    t.datetime "expires_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["digest"], name: "index_realtime_tickets_on_digest", unique: true
    t.index ["expires_at"], name: "index_realtime_tickets_on_expires_at"
    t.index ["membership_id"], name: "index_realtime_tickets_on_membership_id"
  end

  create_table "shopping_list_items", id: :string, force: :cascade do |t|
    t.string "shopping_list_id", null: false
    t.string "ingredient_id"
    t.string "name", null: false
    t.string "shopping_category", null: false
    t.decimal "quantity", precision: 18, scale: 3
    t.string "unit"
    t.string "package_name"
    t.decimal "needed_quantity", precision: 18, scale: 3
    t.string "needed_unit"
    t.json "leftovers", default: [], null: false
    t.string "status", null: false
    t.string "missing_equivalence"
    t.json "meal_ids", default: [], null: false
    t.boolean "in_menu", default: true, null: false
    t.datetime "checked_at"
    t.decimal "checked_quantity", precision: 18, scale: 3
    t.string "checked_unit"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["ingredient_id"], name: "index_shopping_list_items_on_ingredient_id"
    t.index ["shopping_list_id", "ingredient_id"], name: "index_shopping_list_items_on_list_and_ingredient", unique: true, where: "ingredient_id IS NOT NULL"
    t.check_constraint "(checked_quantity IS NULL) = (checked_unit IS NULL)", name: "shopping_list_items_checked_unit_pair"
    t.check_constraint "(needed_quantity IS NULL) = (needed_unit IS NULL)", name: "shopping_list_items_needed_unit_pair"
    t.check_constraint "(quantity IS NULL) = (unit IS NULL)", name: "shopping_list_items_quantity_unit_pair"
    t.check_constraint "json_type(leftovers) = 'array' AND json_type(meal_ids) = 'array'", name: "shopping_list_items_json_arrays"
    t.check_constraint "missing_equivalence IS NULL OR missing_equivalence IN ('grams_per_piece', 'grams_per_ml', 'package_size')", name: "shopping_list_items_known_missing_equivalence"
    t.check_constraint "shopping_category IN ('produce', 'meat', 'deli', 'dairy_eggs', 'bakery_tortillas', 'pantry', 'frozen', 'uncategorized')", name: "shopping_list_items_known_shopping_category"
    t.check_constraint "status IN ('calculated', 'approximate', 'partial')", name: "shopping_list_items_known_status"
    t.check_constraint "unit IS NULL OR unit IN ('g', 'kg', 'ml', 'l', 'piece', 'package')", name: "shopping_list_items_known_unit"
  end

  create_table "shopping_lists", id: :string, force: :cascade do |t|
    t.string "menu_id", null: false
    t.integer "people_count", null: false
    t.json "meals_without_ingredients", default: [], null: false
    t.integer "version", default: 1, null: false
    t.string "source_digest", default: "", null: false
    t.datetime "refreshed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["menu_id"], name: "index_shopping_lists_on_menu_id", unique: true
    t.check_constraint "json_type(meals_without_ingredients) = 'array'", name: "shopping_lists_missing_meals_array"
    t.check_constraint "typeof(people_count) = 'integer' AND people_count BETWEEN 1 AND 100", name: "shopping_lists_people_count_range"
    t.check_constraint "typeof(version) = 'integer' AND version > 0", name: "shopping_lists_version_positive"
  end

  create_table "users", id: :string, force: :cascade do |t|
    t.string "issuer", null: false
    t.string "subject", null: false
    t.string "email"
    t.boolean "email_verified", default: false, null: false
    t.string "name"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.datetime "deleted_at"
    t.index ["email"], name: "index_users_on_email", unique: true, where: "email IS NOT NULL"
    t.index ["issuer", "subject"], name: "index_users_on_issuer_and_subject", unique: true
    t.check_constraint "length(trim(issuer)) > 0", name: "users_issuer_present"
    t.check_constraint "length(trim(subject)) > 0", name: "users_subject_present"
  end

  add_foreign_key "household_settings", "households"
  add_foreign_key "ingredients", "households"
  add_foreign_key "meal_ingredients", "ingredients", on_delete: :restrict
  add_foreign_key "meal_ingredients", "meals", on_delete: :cascade
  add_foreign_key "meal_meal_types", "meals", on_delete: :cascade
  add_foreign_key "meal_preferred_weekdays", "meals", on_delete: :cascade
  add_foreign_key "meals", "households"
  add_foreign_key "memberships", "households"
  add_foreign_key "memberships", "users"
  add_foreign_key "menu_slots", "meals", on_delete: :restrict
  add_foreign_key "menu_slots", "menus", on_delete: :cascade
  add_foreign_key "menus", "households"
  add_foreign_key "realtime_tickets", "memberships", on_delete: :cascade
  add_foreign_key "shopping_list_items", "ingredients", on_delete: :nullify
  add_foreign_key "shopping_list_items", "shopping_lists", on_delete: :cascade
  add_foreign_key "shopping_lists", "menus", on_delete: :cascade
end
