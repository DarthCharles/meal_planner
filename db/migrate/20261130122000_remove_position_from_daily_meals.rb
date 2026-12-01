class RemovePositionFromDailyMeals < ActiveRecord::Migration[8.1]
  def up
    remove_column :daily_meals, :position
  end

  def down
    raise ActiveRecord::IrreversibleMigration, "The original daily meal positions were discarded"
  end
end
