# frozen_string_literal: true

# A buying answer as one whole document: a field left out takes its empty
# value. `validate` puts it on the HouseholdIngredient and returns every field
# error. Values the model would cast into something valid are checked here
# as they were sent.
class BuyingForm
  FIELDS = %i[buy_by package_name package_size package_size_unit brand grams_per_cup grams_per_piece
    omit_from_shopping_list].freeze

  attr_reader :answer

  def initialize(answer:, attributes:)
    @answer = answer
    @attributes = attributes
  end

  # Field key => list of `{code, ...details}`; empty when the answer may be saved.
  def validate
    @fields = {}
    values = FIELDS.index_with { |field| @attributes[field] }
    reject(values, :buy_by, :inclusion) { |value| value.nil? || value.is_a?(String) }
    # Other answers drop their package fields, whatever was sent.
    if values[:buy_by] == "package"
      reject(values, :package_name, :inclusion) { |value| value.nil? || value.is_a?(String) }
      reject(values, :package_size_unit, :inclusion) { |value| value.nil? || value.is_a?(String) }
    end
    # The model would cast these to no value, or to a number.
    reject(values, :grams_per_cup, :not_a_number) { |value| value.nil? || number?(value) }
    reject(values, :grams_per_piece, :not_a_number) { |value| value.nil? || number?(value) }
    if values[:buy_by] == "package"
      # A blank size is a missing one, which the model reports.
      reject(values, :package_size, :not_a_number) { |value| value.nil? || number?(value) || (value.is_a?(String) && value.blank?) }
    end
    reject(values, :brand, :invalid) { |value| value.nil? || value.is_a?(String) }
    values[:omit_from_shopping_list] = false unless @attributes.key?(:omit_from_shopping_list)
    reject(values, :omit_from_shopping_list, :inclusion) { |value| value == true || value == false }

    @answer.assign_attributes(values)
    @answer.validate
    # A rejected value was blanked, so the model's error for that field is moot.
    @fields.reverse_merge!(ApplicationError.from_errors(@answer.errors).fields) if @answer.errors.any?
    @fields
  end

  private

  def number?(value)
    case value
    when Numeric then value.finite?
    when String then Float(value, exception: false)&.finite? || false
    else false
    end
  end

  def reject(values, field, code)
    return if yield(values[field])

    values[field] = nil
    @fields[field.to_s] = [{ code: code.to_s }]
  end
end
