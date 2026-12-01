class MarkUnassignedDailyMeals < ActiveRecord::Migration[8.1]
  def up
    # The old default is indistinguishable from a real breakfast on some rows.
    # Preserve explicit lunch and dinner positions and supported breakfast positions.
    execute <<~SQL
      UPDATE daily_meals
      SET position = -1
      WHERE position = 0
        AND (
          day_id IN (
            SELECT day_id FROM daily_meals
            WHERE position = 0
            GROUP BY day_id HAVING COUNT(*) > 1
          )
          OR (
            day_id NOT IN (SELECT day_id FROM daily_meals WHERE position IN (1, 2))
            AND NOT EXISTS (
              SELECT 1 FROM meal_meal_types
              JOIN meal_types ON meal_types.id = meal_meal_types.meal_type_id
              WHERE meal_meal_types.meal_id = daily_meals.meal_id
                AND meal_types.description = 'breakfast'
            )
          )
        )
    SQL

    change_column_default :daily_meals, :position, from: 0, to: -1
  end

  def down
    raise ActiveRecord::IrreversibleMigration, "The original default positions cannot be distinguished from unassigned positions"
  end
end
