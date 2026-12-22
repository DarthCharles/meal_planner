# frozen_string_literal: true

# The name and section a request sends for a household's addition; one left out
# keeps its value. `validate` puts them on the Ingredient and returns every
# field error. A value that is not text is rejected as sent, because the model
# would cast or drop it.
class AdditionForm
  FIELDS = %i[name shopping_category].freeze
  CODES = { name: :invalid, shopping_category: :inclusion }.freeze

  def initialize(ingredient:, attributes:)
    @ingredient = ingredient
    @attributes = attributes
  end

  # Field key => list of `{code, ...details}`; empty when the save may proceed.
  def validate
    rejected, accepted = @attributes.partition { |_field, value| !(value.nil? || value.is_a?(String)) }.map(&:to_h)
    @ingredient.assign_attributes(accepted)
    @ingredient.validate
    fields = @ingredient.errors.any? ? ApplicationError.from_errors(@ingredient.errors).fields : {}
    # A rejected value was never assigned, so the model's error for that field is moot.
    fields.merge(rejected.to_h { |field, _value| [field.to_s, [{ code: CODES.fetch(field).to_s }]] })
  end
end
