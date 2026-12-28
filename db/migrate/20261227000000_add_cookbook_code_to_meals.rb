# Records the source of a copy and allows one active copy per household.
class AddCookbookCodeToMeals < ActiveRecord::Migration[8.1]
  def change
    add_column :meals, :cookbook_code, :string
    add_index :meals, %i[household_id cookbook_code], unique: true,
      where: "archived_at IS NULL AND cookbook_code IS NOT NULL"
  end
end
