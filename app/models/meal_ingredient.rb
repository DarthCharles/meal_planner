class MealIngredient < ApplicationRecord
  belongs_to :meal
  belongs_to :ingredient

  normalizes_optional_text :note

  validates :unit, inclusion: { in: Unit::CODES }
  validates :position, numericality: { only_integer: true, greater_than_or_equal_to: 0 }
  validate :quantity_within_bounds
  validate :package_size_known
  validate :ingredient_visible_to_household

  def quantity
    Rational(quantity_numerator, quantity_denominator) if quantity_numerator && quantity_denominator&.positive?
  end

  def quantity=(value)
    value = value.to_r if value
    self.quantity_numerator = value&.numerator
    self.quantity_denominator = value&.denominator
  end

  private

  def ingredient_visible_to_household
    return unless meal && ingredient

    errors.add(:ingredient, :invalid) unless ingredient.listed? || ingredient.household_id == meal.household_id
  end

  def quantity_within_bounds
    errors.add(:quantity, :invalid) unless quantity && Quantity.within_bounds?(quantity)
  end

  # `package` means one of the packages the household buys, so its size must be
  # known.
  def package_size_known
    return unless unit == "package" && meal && ingredient

    errors.add(:unit, :package_size_unknown) if meal.household.buying_for(ingredient).package_size.nil?
  end
end
