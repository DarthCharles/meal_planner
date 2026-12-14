# Stores identities from the Auth0 access token.
class CreateUsers < ActiveRecord::Migration[8.1]
  def change
    create_table :users, id: :string do |t|
      t.string :issuer, null: false
      t.string :subject, null: false
      t.string :email
      t.boolean :email_verified, null: false, default: false
      t.string :name
      t.timestamps

      t.check_constraint "length(trim(issuer)) > 0", name: "users_issuer_present"
      t.check_constraint "length(trim(subject)) > 0", name: "users_subject_present"
      t.index [:issuer, :subject], unique: true
    end
  end
end
