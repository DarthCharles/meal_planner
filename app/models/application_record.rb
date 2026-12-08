class ApplicationRecord < ActiveRecord::Base
  primary_abstract_class

  UUID_FORMAT = /\A\h{8}-\h{4}-\h{4}-\h{4}-\h{12}\z/

  # Every table with an `id` uses UUIDv7 text keys (D10): not guessable and
  # ordered by creation. Join tables use composite keys instead.
  before_create :assign_id, if: -> { self.class.primary_key == "id" }

  def self.uuid?(value) = value.is_a?(String) && value.match?(UUID_FORMAT)

  private

  def assign_id
    self.id ||= SecureRandom.uuid_v7
  end
end
