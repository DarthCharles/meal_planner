class CreateSessions < ActiveRecord::Migration[8.1]
  def change
    create_table :sessions, id: :string do |t|
      t.string :user_id, null: false
      t.string :digest, null: false
      t.datetime :expires_at, null: false
      t.timestamps
      t.index :digest, unique: true
      t.index :expires_at
      t.index :user_id
    end
    add_foreign_key :sessions, :users, on_delete: :cascade
  end
end
