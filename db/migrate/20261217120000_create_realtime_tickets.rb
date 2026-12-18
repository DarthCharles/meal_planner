# Stores short-lived Cable credentials as digests in the primary database.
class CreateRealtimeTickets < ActiveRecord::Migration[8.1]
  def change
    create_table :realtime_tickets, id: :string do |t|
      t.references :membership, type: :string, null: false, foreign_key: { on_delete: :cascade }
      t.string :digest, null: false
      t.datetime :expires_at, null: false
      t.timestamps

      t.index :digest, unique: true
      t.index :expires_at
    end
  end
end
