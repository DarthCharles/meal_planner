require "test_helper"
require Rails.root.join("db/migrate/20261130120000_mark_unassigned_daily_meals").to_s
require Rails.root.join("db/migrate/20261130121000_store_scheduled_meal_types").to_s
require Rails.root.join("db/migrate/20261130122000_remove_position_from_daily_meals").to_s

class ScheduledMealTypesMigrationTest < ActiveSupport::TestCase
  class LegacyDatabase < ActiveRecord::Base
    self.abstract_class = true
  end

  self.use_transactional_tests = false

  test "backfills confirmed types before dropping the original positions" do
    LegacyDatabase.establish_connection(adapter: "sqlite3", database: ":memory:")
    LegacyDatabase.connection_pool.with_connection do |connection|
      create_legacy_tables(connection)
      insert_legacy_assignments(connection)

      [MarkUnassignedDailyMeals, StoreScheduledMealTypes, RemovePositionFromDailyMeals].each do |migration_class|
        migration = migration_class.new
        migration.suppress_messages do
          connection.transaction { migration.exec_migration(connection, :up) }
        end
      end

      assert_equal [
        [21, "lunch", 20], [24, "dinner", 30], [27, "breakfast", 10], [29, "extra", nil]
      ], connection.select_rows("SELECT id, description, schedule_order FROM meal_types ORDER BY id")
      assert_equal [
        [101, 1, 11, 27], [102, 1, 12, 21], [103, 1, 13, 24],
        [104, 2, 14, nil], [105, 2, 15, nil],
        [106, 3, 11, nil], [107, 4, 14, 27]
      ], connection.select_rows("SELECT id, day_id, meal_id, meal_type_id FROM daily_meals ORDER BY id")
      assert connection.foreign_key_exists?(:daily_meals, :meal_types, column: :meal_type_id)
      refute connection.column_exists?(:daily_meals, :position)
      assert_raises(ActiveRecord::IrreversibleMigration) do
        RemovePositionFromDailyMeals.new.exec_migration(connection, :down)
      end
    end
  ensure
    LegacyDatabase.remove_connection
  end

  private

  def create_legacy_tables(connection)
    connection.create_table(:days)
    connection.create_table(:meals)
    connection.create_table(:meal_types) do |table|
      table.string :description, null: false, index: { unique: true }
    end
    connection.create_table(:meal_meal_types) do |table|
      table.references :meal, null: false, foreign_key: true
      table.references :meal_type, null: false, foreign_key: true
    end
    connection.create_table(:daily_meals) do |table|
      table.references :day, null: false, foreign_key: true
      table.references :meal, null: false, foreign_key: true
      table.integer :position, default: 0, null: false
      table.index [:day_id, :meal_id], unique: true
    end
  end

  def insert_legacy_assignments(connection)
    connection.execute("INSERT INTO days (id) VALUES (1), (2), (3), (4)")
    connection.execute("INSERT INTO meals (id) VALUES (11), (12), (13), (14), (15)")
    connection.execute(<<~SQL)
      INSERT INTO meal_types (id, description)
      VALUES (21, 'lunch'), (24, 'dinner'), (27, 'breakfast'), (29, 'extra')
    SQL
    connection.execute("INSERT INTO meal_meal_types (meal_id, meal_type_id) VALUES (11, 21), (14, 27), (15, 21)")
    # A generated day with a retagged breakfast, two default positions on a
    # legacy day, a lone retagged breakfast, and a lone tagged breakfast.
    connection.execute(<<~SQL)
      INSERT INTO daily_meals (id, day_id, meal_id, position)
      VALUES (101, 1, 11, 0), (102, 1, 12, 1), (103, 1, 13, 2),
             (104, 2, 14, 0), (105, 2, 15, 0), (106, 3, 11, 0), (107, 4, 14, 0)
    SQL
  end
end
