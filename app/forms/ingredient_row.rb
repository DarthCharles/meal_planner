# frozen_string_literal: true

# One recipe row of a meal save, parsed before anything is written. Its field
# errors are keyed as the API reports them, such as `ingredients[2].unit`.
# MealForm resolves its `ingredient`: a catalog record, or a new unsaved one
# shared by every row that names it.
class IngredientRow
  attr_reader :index, :unit, :quantity, :note, :ingredient_id, :name, :normalized_name, :shopping_category, :errors
  attr_accessor :ingredient
  # True for the first row that names a new ingredient.
  attr_accessor :creates_ingredient

  def initialize(index, attributes)
    @index = index
    @key = "ingredients[#{index}]"
    @errors = {}
    @unit = Unit.normalize(attributes[:unit])
    add(:unit, :inclusion) unless unit_valid?
    @quantity = Quantity.parse(attributes[:quantity])
    add(:quantity, :invalid) unless @quantity
    parse_note(attributes[:note])
    parse_ingredient(attributes[:ingredient_id], attributes[:name])
    @shopping_category = attributes[:shopping_category]
  end

  def unit_valid? = Unit::CODES.include?(@unit)

  # `field` nil reports on the row itself.
  def add(field, code, **details)
    (@errors[field ? "#{@key}.#{field}" : @key] ||= []) << { code: code.to_s, **details }
  end

  # Field errors of the row's new ingredient, under the row.
  def add_ingredient_errors(errors)
    ApplicationError.from_errors(errors).fields.each do |attribute, entries|
      (@errors["#{@key}.#{attribute}"] ||= []).concat(entries)
    end
  end

  private

  def parse_note(note)
    if note.nil? || note.is_a?(String)
      @note = note&.strip.presence
    else
      add(:note, :invalid)
    end
  end

  # Exactly one of a catalog id or a nonblank name.
  def parse_ingredient(id, name)
    has_id = !id.nil?
    has_name = name.is_a?(String) && name.strip.present?
    if has_id == has_name || !(name.nil? || name.is_a?(String))
      add(nil, :ingredient_id_or_name)
    elsif has_id
      @ingredient_id = id
    else
      @name = name
      @normalized_name = IngredientName.normalize(name)
    end
  end
end
