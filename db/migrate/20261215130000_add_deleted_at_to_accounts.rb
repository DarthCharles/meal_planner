# Records when a user, membership, or household was soft-deleted.
class AddDeletedAtToAccounts < ActiveRecord::Migration[8.1]
  def change
    add_column :households, :deleted_at, :datetime
    add_column :memberships, :deleted_at, :datetime
    add_column :users, :deleted_at, :datetime
  end
end
