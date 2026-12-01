class StoreScheduledMealTypes < ActiveRecord::Migration[8.1]
  def change
    add_column :meal_types, :schedule_order, :integer
    add_reference :daily_meals, :meal_type, foreign_key: true

    reversible do |direction|
      direction.up do
        execute <<~SQL
          UPDATE meal_types
          SET schedule_order = CASE description WHEN 'breakfast' THEN 10 WHEN 'lunch' THEN 20 WHEN 'dinner' THEN 30 END
          WHERE description IN ('breakfast', 'lunch', 'dinner')
        SQL
        execute <<~SQL
          UPDATE daily_meals
          SET meal_type_id = (
            SELECT id FROM meal_types
            WHERE description = CASE daily_meals.position WHEN 0 THEN 'breakfast' WHEN 1 THEN 'lunch' WHEN 2 THEN 'dinner' END
          )
          WHERE position IN (0, 1, 2)
        SQL
      end
    end
  end
end
