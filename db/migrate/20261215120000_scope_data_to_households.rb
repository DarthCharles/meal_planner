class ScopeDataToHouseholds < ActiveRecord::Migration[8.1]
  disable_ddl_transaction!

  def up
    # SQLite cannot switch off foreign keys inside a transaction. Keep them
    # off for the rebuilds so dropping the old tables never cascades deletes.
    connection.disable_referential_integrity do
      connection.transaction do
        scope_existing_data
        connection.check_all_foreign_keys_valid!
      end
    end
  end

  def down
    raise ActiveRecord::IrreversibleMigration, "Households may have overlapping names and menu weeks"
  end

  private

  def scope_existing_data
    create_table :households, id: :string do |t|
      t.string :name, null: false
      t.timestamps
      t.check_constraint "length(trim(name)) > 0", name: "households_name_present"
    end

    create_table :memberships, id: :string do |t|
      t.references :household, type: :string, null: false, foreign_key: true
      t.references :user, type: :string, null: false, foreign_key: true, index: { unique: true }
      t.string :role, null: false
      t.datetime :joined_at, null: false
      t.timestamps
      t.check_constraint "role IN ('owner', 'member')", name: "memberships_known_role"
      t.index :household_id, unique: true, where: "role = 'owner'", name: "index_memberships_on_one_owner"
    end

    household_id = connection.quote(SecureRandom.uuid_v7)
    execute "INSERT INTO households (id, name, created_at, updated_at) VALUES (#{household_id}, 'Comal', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"

    %i[meals ingredients menus household_settings].each do |table|
      add_column table, :household_id, :string
      execute "UPDATE #{table} SET household_id = #{household_id}"
      change_column_null table, :household_id, false
      add_foreign_key table, :households
    end

    # Use the existing column default when settings have never been written.
    execute <<~SQL
      INSERT INTO household_settings (id, household_id, created_at, updated_at)
      SELECT #{connection.quote(SecureRandom.uuid_v7)}, #{household_id}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
      WHERE NOT EXISTS (SELECT 1 FROM household_settings)
    SQL

    remove_index :meals, :normalized_name
    remove_index :ingredients, :normalized_name
    remove_index :menus, :week_start
    add_index :meals, [:household_id, :normalized_name], unique: true, where: "archived_at IS NULL"
    add_index :ingredients, [:household_id, :normalized_name], unique: true
    add_index :menus, [:household_id, :week_start], unique: true
    # The previous settings lookup used the oldest row as the effective default.
    execute <<~SQL
      DELETE FROM household_settings
      WHERE id <> (SELECT id FROM household_settings ORDER BY created_at, id LIMIT 1)
    SQL
    add_index :household_settings, :household_id, unique: true
  end
end
