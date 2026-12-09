class ApplicationRecord < ActiveRecord::Base
  primary_abstract_class

  UUID_FORMAT = /\A\h{8}-\h{4}-\h{4}-\h{4}-\h{12}\z/

  # Every table with an `id` uses UUIDv7 text keys (D10): not guessable and
  # ordered by creation. Join tables use composite keys instead.
  before_create :assign_id, if: -> { self.class.primary_key == "id" }

  def self.uuid?(value) = value.is_a?(String) && value.match?(UUID_FORMAT)

  # Optional text: surrounding spaces removed, and blank stored as null.
  def self.normalizes_optional_text(*attributes)
    normalizes(*attributes, with: ->(text) { text.is_a?(String) ? text.strip.presence : text })
  end

  # The one lookup of a client-supplied id; any value that is not a UUID finds
  # nothing. Works on scopes and associations, as
  # `menu.slots.find_uuid!(id, not_found: :slot_not_found)`. Loads without
  # LIMIT so an eager_load still reads the record and its children in one query.
  def self.find_uuid(id)
    where(id: id).to_a.first if uuid?(id)
  end

  # The 404 code for a missing record of this model, such as `menu_not_found`.
  def self.not_found_code = "#{model_name.singular}_not_found"

  # As find_uuid, but raises ApplicationError `<model>_not_found` (404).
  def self.find_uuid!(id, not_found: not_found_code)
    find_uuid(id) || raise(ApplicationError.not_found(not_found))
  end

  # Responses go through app/serializers; rendering a record directly would
  # expose every column.
  def as_json(_options = nil)
    raise NotImplementedError, "serialize #{self.class.name} with its serializer in app/serializers"
  end

  private

  def assign_id
    self.id ||= SecureRandom.uuid_v7
  end
end
