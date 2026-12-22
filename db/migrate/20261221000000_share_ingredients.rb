# frozen_string_literal: true

# Turns each household's ingredients into its additions to a list every
# household shares, moves to household_ingredients the package answers, weights,
# and omissions from shopping lists, and deletes the saved shopping lists, which
# are rebuilt from their menus. Uses
# only SQL and its own constants, so later changes to the application cannot
# change what it does. It stops before changing anything when the data cannot
# be moved without package contents that only the household knows.
class ShareIngredients < ActiveRecord::Migration[8.1]
  # The only answer kept: an ingredient with package contents that is bought in
  # packages, or that a recipe measures in packages. The application filled in
  # `piece` and `weight` itself, from the first recipe row, so they are not
  # answers, and `volume` is no longer one.
  PACKAGE_ANSWER = <<~SQL
    CASE WHEN package_size IS NOT NULL AND (buy_by = 'package' OR EXISTS (
      SELECT 1 FROM meal_ingredients WHERE meal_ingredients.ingredient_id = ingredients.id AND unit = 'package'))
      THEN 'package'
    END
  SQL
  UNITS = "'g', 'kg', 'ml', 'l', 'teaspoon', 'tablespoon', 'cup', 'piece', 'package'"
  MAXIMUM_GRAMS = 1_000_000

  def up
    stop_unless_movable!
    execute "DELETE FROM shopping_lists"
    create_household_ingredients
    move_answers
    change_ingredients
    change_shopping_list_items
  end

  def down
    raise ActiveRecord::IrreversibleMigration,
      "Dropped buying answers and shopping lists cannot be restored; restore the backup instead"
  end

  private

  def stop_unless_movable!
    problems =
      problems_with("is measured in packages but has no package contents",
        "meal_ingredients.unit = 'package' AND ingredients.package_size IS NULL") +
      problems_with("has a grams_per_ml too large to be a cup weight",
        "ingredients.grams_per_ml * 240 > #{MAXIMUM_GRAMS}")
    return if problems.empty?

    raise "Nothing was changed. Fix these, then migrate again:\n#{problems.join("\n")}"
  end

  # One line per ingredient that meets the condition, with the meals whose rows
  # meet it.
  def problems_with(problem, condition)
    rows = connection.select_all(<<~SQL).to_a
      SELECT ingredients.id, ingredients.name, ingredients.household_id, meals.name AS meal_name, meals.archived_at
      FROM ingredients
      LEFT JOIN meal_ingredients ON meal_ingredients.ingredient_id = ingredients.id
      LEFT JOIN meals ON meals.id = meal_ingredients.meal_id
      WHERE #{condition}
      ORDER BY ingredients.household_id, ingredients.normalized_name, ingredients.id, meals.normalized_name, meals.id
    SQL
    rows.group_by { |row| row["id"] }.values.map do |ingredient_rows|
      ingredient = ingredient_rows.first
      line = "- #{ingredient["name"]} (ingredient #{ingredient["id"]}, household #{ingredient["household_id"]}) #{problem}"
      meals = ingredient_rows.filter_map do |row|
        row["archived_at"] ? "#{row["meal_name"]} (archived)" : row["meal_name"]
      end
      meals.any? ? "#{line}; meals: #{meals.uniq.join(", ")}" : line
    end
  end

  def create_household_ingredients
    create_table :household_ingredients, id: :string do |t|
      t.string :household_id, null: false
      t.string :ingredient_id, null: false
      t.string :buy_by
      t.string :package_name
      t.decimal :package_size, precision: 18, scale: 6
      t.string :package_size_unit
      t.string :brand
      t.decimal :grams_per_cup, precision: 18, scale: 6
      t.decimal :grams_per_piece, precision: 18, scale: 6
      t.boolean :omit_from_shopping_list, default: false, null: false
      t.timestamps
      t.index [:household_id, :ingredient_id], unique: true
      t.index :ingredient_id
      t.check_constraint "buy_by::text IN ('piece', 'weight', 'package')", name: "household_ingredients_known_buy_by"
      t.check_constraint "num_nonnulls(package_name, package_size, package_size_unit) = CASE WHEN buy_by = 'package' THEN 3 ELSE 0 END",
        name: "household_ingredients_package_fields"
      t.check_constraint "package_name::text IN ('jar', 'can', 'bag', 'bottle', 'box', 'package')",
        name: "household_ingredients_known_package_name"
      t.check_constraint "package_size_unit::text IN ('g', 'kg', 'ml', 'l', 'piece')",
        name: "household_ingredients_known_package_size_unit"
      t.check_constraint "package_size > 0 AND package_size <= #{MAXIMUM_GRAMS}",
        name: "household_ingredients_package_size_range"
      t.check_constraint "grams_per_cup > 0 AND grams_per_cup <= #{MAXIMUM_GRAMS}",
        name: "household_ingredients_grams_per_cup_range"
      t.check_constraint "grams_per_piece > 0 AND grams_per_piece <= #{MAXIMUM_GRAMS}",
        name: "household_ingredients_grams_per_piece_range"
      t.check_constraint "trim(brand) <> ''", name: "household_ingredients_brand_not_blank"
    end
    add_foreign_key :household_ingredients, :households
    add_foreign_key :household_ingredients, :ingredients, on_delete: :cascade
  end

  # Only an ingredient with a package answer, a weight, or an omission gets a
  # row.
  def move_answers
    execute <<~SQL
      INSERT INTO household_ingredients (id, household_id, ingredient_id, buy_by, package_name, package_size,
        package_size_unit, grams_per_cup, grams_per_piece, omit_from_shopping_list, created_at, updated_at)
      SELECT uuidv7()::text, household_id, id, answer,
        CASE WHEN answer = 'package' THEN COALESCE(package_name, 'package') END,
        CASE WHEN answer = 'package' THEN package_size END,
        CASE WHEN answer = 'package' THEN package_size_unit END,
        grams_per_ml * 240, grams_per_piece, omit_from_shopping_list, created_at, updated_at
      FROM (SELECT ingredients.*, #{PACKAGE_ANSWER} AS answer FROM ingredients) AS ingredients
      WHERE answer IS NOT NULL OR grams_per_ml IS NOT NULL OR grams_per_piece IS NOT NULL OR omit_from_shopping_list
    SQL
  end

  # Every current ingredient becomes an addition of its household.
  def change_ingredients
    remove_check_constraint :ingredients, name: "ingredients_package_size_pair"
    remove_check_constraint :ingredients, name: "ingredients_package_named"
    %i[buy_by package_name package_size package_size_unit grams_per_ml omit_from_shopping_list].each do |column|
      remove_column :ingredients, column
    end
    remove_index :ingredients, [:household_id, :normalized_name], unique: true
    remove_check_constraint :ingredients, name: "ingredients_name_present"

    change_column_null :ingredients, :household_id, true
    add_column :ingredients, :code, :string
    rename_column :ingredients, :name, :name_es
    rename_column :ingredients, :normalized_name, :normalized_name_es
    add_column :ingredients, :name_en, :string
    add_column :ingredients, :normalized_name_en, :string, collation: "C"
    add_column :ingredients, :synonyms_es, :string, array: true, default: [], null: false
    add_column :ingredients, :synonyms_en, :string, array: true, default: [], null: false
    add_column :ingredients, :grams_per_cup, :decimal, precision: 18, scale: 6
    add_column :ingredients, :kcal_per_100g, :decimal, precision: 18, scale: 6
    execute "UPDATE ingredients SET name_en = name_es, normalized_name_en = normalized_name_es, grams_per_piece = NULL"
    change_column_null :ingredients, :name_en, false
    change_column_null :ingredients, :normalized_name_en, false

    add_index :ingredients, :code, unique: true
    add_index :ingredients, :normalized_name_es, unique: true, where: "household_id IS NULL",
      name: "index_listed_ingredients_on_normalized_name_es"
    add_index :ingredients, :normalized_name_en, unique: true, where: "household_id IS NULL",
      name: "index_listed_ingredients_on_normalized_name_en"
    add_index :ingredients, [:household_id, :normalized_name_es], unique: true, where: "household_id IS NOT NULL",
      name: "index_added_ingredients_on_household_id_and_normalized_name"

    add_check_constraint :ingredients, "(household_id IS NULL) = (code IS NOT NULL)", name: "ingredients_listed_or_added"
    add_check_constraint :ingredients, <<~SQL.squish, name: "ingredients_addition_fields"
      household_id IS NULL OR (name_es = name_en AND synonyms_es = '{}' AND synonyms_en = '{}'
        AND num_nonnulls(grams_per_cup, grams_per_piece, kcal_per_100g) = 0)
    SQL
    add_check_constraint :ingredients, "length(trim(name_es)) > 0 AND length(trim(name_en)) > 0",
      name: "ingredients_name_present"
    add_check_constraint :ingredients, "grams_per_cup > 0 AND grams_per_cup <= #{MAXIMUM_GRAMS}",
      name: "ingredients_grams_per_cup_range"
    # Water and salt have none.
    add_check_constraint :ingredients, "kcal_per_100g >= 0 AND kcal_per_100g <= #{MAXIMUM_GRAMS}",
      name: "ingredients_kcal_per_100g_range"
  end

  # The table is empty, so its new columns need no values.
  def change_shopping_list_items
    %w[needed_unit_pair quantity_unit_pair json_arrays known_unit].each do |name|
      remove_check_constraint :shopping_list_items, name: "shopping_list_items_#{name}"
    end
    %i[name shopping_category needed_quantity needed_unit leftovers status missing_equivalence].each do |column|
      remove_column :shopping_list_items, column
    end
    add_column :shopping_list_items, :brand, :string
    add_column :shopping_list_items, :approximate, :boolean, default: false, null: false
    %i[ingredient_id quantity unit].each { |column| change_column_null :shopping_list_items, column, false }
    add_check_constraint :shopping_list_items, "json_typeof(meal_ids) = 'array'", name: "shopping_list_items_json_arrays"
    add_check_constraint :shopping_list_items, "unit::text IN (#{UNITS})", name: "shopping_list_items_known_unit"

    remove_index :shopping_list_items, name: "index_shopping_list_items_on_list_and_ingredient"
    add_index :shopping_list_items, [:shopping_list_id, :ingredient_id], unique: true,
      name: "index_shopping_list_items_on_list_and_ingredient"
    remove_foreign_key :shopping_list_items, :ingredients
    add_foreign_key :shopping_list_items, :ingredients, on_delete: :cascade
  end
end
