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

ActiveRecord::Schema[8.1].define(version: 2026_12_27_000001) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"

  create_table "household_ingredients", id: :string, force: :cascade do |t|
    t.string "household_id", null: false
    t.string "ingredient_id", null: false
    t.string "buy_by"
    t.string "package_name"
    t.decimal "package_size", precision: 18, scale: 6
    t.string "package_size_unit"
    t.string "brand"
    t.decimal "grams_per_cup", precision: 18, scale: 6
    t.decimal "grams_per_piece", precision: 18, scale: 6
    t.boolean "omit_from_shopping_list", default: false, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["household_id", "ingredient_id"], name: "index_household_ingredients_on_household_id_and_ingredient_id", unique: true
    t.index ["ingredient_id"], name: "index_household_ingredients_on_ingredient_id"
    t.check_constraint "TRIM(BOTH FROM brand) <> ''::text", name: "household_ingredients_brand_not_blank"
    t.check_constraint "buy_by::text = ANY (ARRAY['piece'::text, 'weight'::text, 'package'::text])", name: "household_ingredients_known_buy_by"
    t.check_constraint "grams_per_cup > 0::numeric AND grams_per_cup <= 1000000::numeric", name: "household_ingredients_grams_per_cup_range"
    t.check_constraint "grams_per_piece > 0::numeric AND grams_per_piece <= 1000000::numeric", name: "household_ingredients_grams_per_piece_range"
    t.check_constraint "num_nonnulls(package_name, package_size, package_size_unit) =\nCASE\n    WHEN buy_by::text = 'package'::text THEN 3\n    ELSE 0\nEND", name: "household_ingredients_package_fields"
    t.check_constraint "package_name::text = ANY (ARRAY['jar'::text, 'can'::text, 'bag'::text, 'bottle'::text, 'box'::text, 'package'::text])", name: "household_ingredients_known_package_name"
    t.check_constraint "package_size > 0::numeric AND package_size <= 1000000::numeric", name: "household_ingredients_package_size_range"
    t.check_constraint "package_size_unit::text = ANY (ARRAY['g'::text, 'kg'::text, 'ml'::text, 'l'::text, 'piece'::text])", name: "household_ingredients_known_package_size_unit"
  end

  create_table "household_settings", id: :string, force: :cascade do |t|
    t.integer "default_people_count", default: 2, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "household_id", null: false
    t.index ["household_id"], name: "index_household_settings_on_household_id", unique: true
    t.check_constraint "default_people_count >= 1 AND default_people_count <= 100", name: "household_settings_default_people_count_range"
  end

  create_table "households", id: :string, force: :cascade do |t|
    t.string "name", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.datetime "deleted_at"
    t.check_constraint "length(TRIM(BOTH FROM name)) > 0", name: "households_name_present"
  end

  create_table "ingredients", id: :string, force: :cascade do |t|
    t.string "name_es", null: false
    t.string "normalized_name_es", null: false, collation: "C"
    t.string "shopping_category", default: "uncategorized", null: false
    t.decimal "grams_per_piece", precision: 18, scale: 6
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "household_id"
    t.string "code"
    t.string "name_en", null: false
    t.string "normalized_name_en", null: false, collation: "C"
    t.string "synonyms_es", default: [], null: false, array: true
    t.string "synonyms_en", default: [], null: false, array: true
    t.decimal "grams_per_cup", precision: 18, scale: 6
    t.decimal "kcal_per_100g", precision: 18, scale: 6
    t.index ["code"], name: "index_ingredients_on_code", unique: true
    t.index ["household_id", "normalized_name_es"], name: "index_added_ingredients_on_household_id_and_normalized_name", unique: true, where: "(household_id IS NOT NULL)"
    t.index ["normalized_name_en"], name: "index_listed_ingredients_on_normalized_name_en", unique: true, where: "(household_id IS NULL)"
    t.index ["normalized_name_es"], name: "index_listed_ingredients_on_normalized_name_es", unique: true, where: "(household_id IS NULL)"
    t.check_constraint "(household_id IS NULL) = (code IS NOT NULL)", name: "ingredients_listed_or_added"
    t.check_constraint "grams_per_cup > 0::numeric AND grams_per_cup <= 1000000::numeric", name: "ingredients_grams_per_cup_range"
    t.check_constraint "grams_per_piece IS NULL OR grams_per_piece > 0::numeric AND grams_per_piece <= 1000000::numeric", name: "ingredients_grams_per_piece_range"
    t.check_constraint "household_id IS NULL OR name_es::text = name_en::text AND synonyms_es = '{}'::character varying[] AND synonyms_en = '{}'::character varying[] AND num_nonnulls(grams_per_cup, grams_per_piece, kcal_per_100g) = 0", name: "ingredients_addition_fields"
    t.check_constraint "kcal_per_100g >= 0::numeric AND kcal_per_100g <= 1000000::numeric", name: "ingredients_kcal_per_100g_range"
    t.check_constraint "length(TRIM(BOTH FROM name_es)) > 0 AND length(TRIM(BOTH FROM name_en)) > 0", name: "ingredients_name_present"
    t.check_constraint "shopping_category::text = ANY (ARRAY['produce'::text, 'meat'::text, 'deli'::text, 'dairy_eggs'::text, 'bakery_tortillas'::text, 'pantry'::text, 'frozen'::text, 'uncategorized'::text])", name: "ingredients_known_shopping_category"
  end

  create_table "meal_ingredients", id: :string, force: :cascade do |t|
    t.string "meal_id", null: false
    t.string "ingredient_id", null: false
    t.bigint "quantity_numerator", null: false
    t.bigint "quantity_denominator", null: false
    t.string "unit", null: false
    t.string "note"
    t.integer "position", null: false
    t.index ["ingredient_id"], name: "index_meal_ingredients_on_ingredient_id"
    t.index ["meal_id", "position"], name: "index_meal_ingredients_on_meal_id_and_position", unique: true
    t.check_constraint "\"position\" >= 0", name: "meal_ingredients_position_range"
    t.check_constraint "note IS NULL OR TRIM(BOTH FROM note) <> ''::text", name: "meal_ingredients_note_not_blank"
    t.check_constraint "quantity_numerator > 0 AND quantity_denominator > 0 AND quantity_numerator::numeric <= (1000000::numeric * quantity_denominator::numeric)", name: "meal_ingredients_quantity_range"
    t.check_constraint "unit::text = ANY (ARRAY['g'::text, 'kg'::text, 'ml'::text, 'l'::text, 'teaspoon'::text, 'tablespoon'::text, 'cup'::text, 'piece'::text, 'package'::text])", name: "meal_ingredients_known_unit"
  end

  create_table "meal_meal_types", primary_key: ["meal_id", "meal_type"], force: :cascade do |t|
    t.string "meal_id", null: false
    t.string "meal_type", null: false
    t.check_constraint "meal_type::text = ANY (ARRAY['breakfast'::text, 'lunch'::text, 'dinner'::text])", name: "meal_meal_types_known_type"
  end

  create_table "meal_preferred_weekdays", primary_key: ["meal_id", "weekday"], force: :cascade do |t|
    t.string "meal_id", null: false
    t.integer "weekday", null: false
    t.check_constraint "weekday >= 1 AND weekday <= 7", name: "meal_preferred_weekdays_range"
  end

  create_table "meals", id: :string, force: :cascade do |t|
    t.string "name", null: false
    t.string "normalized_name", null: false, collation: "C"
    t.text "instructions"
    t.string "recipe_url"
    t.integer "servings", null: false
    t.datetime "archived_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "household_id", null: false
    t.string "cookbook_code"
    t.index ["household_id", "cookbook_code"], name: "index_meals_on_household_id_and_cookbook_code", unique: true, where: "((archived_at IS NULL) AND (cookbook_code IS NOT NULL))"
    t.index ["household_id", "normalized_name"], name: "index_meals_on_household_id_and_normalized_name", unique: true, where: "(archived_at IS NULL)"
    t.check_constraint "instructions IS NULL OR TRIM(BOTH FROM instructions) <> ''::text", name: "meals_instructions_not_blank"
    t.check_constraint "length(TRIM(BOTH FROM name)) >= 1 AND length(TRIM(BOTH FROM name)) <= 120", name: "meals_name_length"
    t.check_constraint "recipe_url IS NULL OR (recipe_url::text ~~* 'http://_%'::text OR recipe_url::text ~~* 'https://_%'::text) AND length(recipe_url::text) <= 2048", name: "meals_recipe_url_http"
    t.check_constraint "servings >= 1 AND servings <= 100", name: "meals_servings_range"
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
    t.index ["household_id"], name: "index_memberships_on_one_owner", unique: true, where: "((role)::text = 'owner'::text)"
    t.index ["user_id"], name: "index_memberships_on_user_id", unique: true
    t.check_constraint "role::text = ANY (ARRAY['owner'::text, 'member'::text])", name: "memberships_known_role"
  end

  create_table "menu_slots", id: :string, force: :cascade do |t|
    t.string "menu_id", null: false
    t.integer "weekday", null: false
    t.string "meal_type", null: false
    t.string "meal_id", null: false
    t.index ["meal_id"], name: "index_menu_slots_on_meal_id"
    t.index ["menu_id", "weekday", "meal_id"], name: "index_menu_slots_on_menu_id_and_weekday_and_meal_id", unique: true
    t.index ["menu_id", "weekday", "meal_type"], name: "index_menu_slots_on_menu_id_and_weekday_and_meal_type", unique: true
    t.check_constraint "meal_type::text = ANY (ARRAY['breakfast'::text, 'lunch'::text, 'dinner'::text])", name: "menu_slots_known_meal_type"
    t.check_constraint "weekday >= 1 AND weekday <= 7", name: "menu_slots_weekday_range"
  end

  create_table "menus", id: :string, force: :cascade do |t|
    t.date "week_start", null: false
    t.integer "people_count", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "household_id", null: false
    t.index ["household_id", "week_start"], name: "index_menus_on_household_id_and_week_start", unique: true
    t.check_constraint "EXTRACT(isodow FROM week_start) = 1::numeric", name: "menus_week_starts_monday"
    t.check_constraint "people_count >= 1 AND people_count <= 100", name: "menus_people_count_range"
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

  create_table "sessions", id: :string, force: :cascade do |t|
    t.string "user_id", null: false
    t.string "digest", null: false
    t.datetime "expires_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["digest"], name: "index_sessions_on_digest", unique: true
    t.index ["expires_at"], name: "index_sessions_on_expires_at"
    t.index ["user_id"], name: "index_sessions_on_user_id"
  end

  create_table "shopping_list_items", id: :string, force: :cascade do |t|
    t.string "shopping_list_id", null: false
    t.string "ingredient_id", null: false
    t.decimal "quantity", precision: 18, scale: 3, null: false
    t.string "unit", null: false
    t.string "package_name"
    t.json "meal_ids", default: [], null: false
    t.boolean "in_menu", default: true, null: false
    t.datetime "checked_at"
    t.decimal "checked_quantity", precision: 18, scale: 3
    t.string "checked_unit"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "brand"
    t.boolean "approximate", default: false, null: false
    t.index ["ingredient_id"], name: "index_shopping_list_items_on_ingredient_id"
    t.index ["shopping_list_id", "ingredient_id"], name: "index_shopping_list_items_on_list_and_ingredient", unique: true
    t.check_constraint "(checked_quantity IS NULL) = (checked_unit IS NULL)", name: "shopping_list_items_checked_unit_pair"
    t.check_constraint "json_typeof(meal_ids) = 'array'::text", name: "shopping_list_items_json_arrays"
    t.check_constraint "unit::text = ANY (ARRAY['g'::text, 'kg'::text, 'ml'::text, 'l'::text, 'teaspoon'::text, 'tablespoon'::text, 'cup'::text, 'piece'::text, 'package'::text])", name: "shopping_list_items_known_unit"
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
    t.check_constraint "json_typeof(meals_without_ingredients) = 'array'::text", name: "shopping_lists_missing_meals_array"
    t.check_constraint "people_count >= 1 AND people_count <= 100", name: "shopping_lists_people_count_range"
    t.check_constraint "version > 0", name: "shopping_lists_version_positive"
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
    t.index ["email"], name: "index_users_on_email", unique: true, where: "(email IS NOT NULL)"
    t.index ["issuer", "subject"], name: "index_users_on_issuer_and_subject", unique: true
    t.check_constraint "length(TRIM(BOTH FROM issuer)) > 0", name: "users_issuer_present"
    t.check_constraint "length(TRIM(BOTH FROM subject)) > 0", name: "users_subject_present"
  end

  add_foreign_key "household_ingredients", "households"
  add_foreign_key "household_ingredients", "ingredients", on_delete: :cascade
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
  add_foreign_key "sessions", "users", on_delete: :cascade
  add_foreign_key "shopping_list_items", "ingredients", on_delete: :cascade
  add_foreign_key "shopping_list_items", "shopping_lists", on_delete: :cascade
  add_foreign_key "shopping_lists", "menus", on_delete: :cascade
end
