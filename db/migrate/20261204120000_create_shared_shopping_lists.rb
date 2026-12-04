class CreateSharedShoppingLists < ActiveRecord::Migration[8.1]
  def change
    create_table :shopping_lists do |t|
      t.references :menu, null: false, index: { unique: true }, foreign_key: { on_delete: :cascade }
      t.datetime :from, null: false
      t.datetime :to, null: false
      t.integer :people_count, null: false
      t.json :meals_without_ingredients, default: [], null: false
      t.timestamps

      t.check_constraint "people_count > 0 AND typeof(people_count) = 'integer'", name: "shopping_lists_positive_people_count"
      t.check_constraint "json_type(meals_without_ingredients) = 'array'", name: "shopping_lists_missing_meals_array"
    end

    create_table :shopping_list_items do |t|
      t.references :shopping_list, null: false, index: false, foreign_key: { on_delete: :cascade }
      t.integer :ingredient_id, null: false
      t.string :name, null: false
      t.string :shopping_category, null: false
      t.string :quantity
      t.string :unit
      t.json :presentation
      t.datetime :checked_at
      t.timestamps

      t.index [:shopping_list_id, :ingredient_id], unique: true, name: "index_shopping_list_items_on_list_and_ingredient"
      t.check_constraint "(quantity IS NULL) = (unit IS NULL)", name: "shopping_list_items_quantity_unit_pair"
      t.check_constraint "presentation IS NULL OR json_type(presentation) = 'object'", name: "shopping_list_items_presentation_object"
    end
  end
end
