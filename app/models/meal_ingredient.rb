class MealIngredient < ApplicationRecord
  belongs_to :meal
  belongs_to :ingredient

  normalizes :note, with: ->(note) { note.is_a?(String) ? note.strip.presence : note }

  validates :unit, inclusion: { in: Unit::CODES }
  validates :position, numericality: { only_integer: true, greater_than_or_equal_to: 0 }
  validate :quantity_within_bounds
  validate :package_size_known

  def quantity
    Rational(quantity_numerator, quantity_denominator) if quantity_numerator && quantity_denominator&.positive?
  end

  def quantity=(value)
    value = value.to_r if value
    self.quantity_numerator = value&.numerator
    self.quantity_denominator = value&.denominator
  end

  def as_json(_options = nil)
    {
      id: id,
      ingredient_id: ingredient_id,
      name: ingredient.name,
      quantity: Quantity.format(quantity),
      unit: unit,
      package_name: unit == "package" ? ingredient.package_name : nil,
      note: note,
      position: position
    }
  end

  private

  def quantity_within_bounds
    errors.add(:quantity, :invalid) unless quantity && Quantity.within_bounds?(quantity)
  end

  # `package` means one of the ingredient's packages, so its size must be known.
  def package_size_known
    errors.add(:unit, :package_size_unknown) if unit == "package" && ingredient && ingredient.package_size.nil?
  end
end
