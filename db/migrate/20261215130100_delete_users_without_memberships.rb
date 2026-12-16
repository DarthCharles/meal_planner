# Removes token-created users who were never given a household membership.
class DeleteUsersWithoutMemberships < ActiveRecord::Migration[8.1]
  def up
    execute <<~SQL
      DELETE FROM users
      WHERE NOT EXISTS (
        SELECT 1 FROM memberships WHERE memberships.user_id = users.id
      )
    SQL
  end

  def down
    raise ActiveRecord::IrreversibleMigration
  end
end
