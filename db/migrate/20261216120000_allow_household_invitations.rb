# Allows pending memberships and normalizes existing emails before enforcing uniqueness.
class AllowHouseholdInvitations < ActiveRecord::Migration[8.1]
  class ExistingUser < ActiveRecord::Base
    self.table_name = "users"
  end

  def up
    change_column_null :memberships, :joined_at, true
    emails = ExistingUser.where.not(email: nil)
    changed = 0
    say "Before email normalization: #{ExistingUser.count} users, #{emails.count} non-null emails"
    emails.find_each do |user|
      email = user.email.strip.downcase
      next if user.email == email

      user.update_columns(email: email)
      changed += 1
    end
    add_index :users, :email, unique: true, where: "email IS NOT NULL"
    say "After email normalization: #{ExistingUser.count} users, #{emails.count} non-null emails, #{changed} normalized"
  end

  def down
    change_column_null :memberships, :joined_at, false
    remove_index :users, :email
  end
end
