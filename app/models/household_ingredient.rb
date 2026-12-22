# How one household buys one ingredient: its answer, brand, weight corrections,
# and whether shopping lists leave it off. A household has none until it saves
# one; `Household#buying_for` answers either way.
class HouseholdIngredient < ApplicationRecord
  # How the household buys it; nil until the household says.
  BUY_BY = %w[piece weight package].freeze
  PACKAGE_NAMES = %w[jar can bag bottle box package].freeze
  PACKAGE_SIZE_UNITS = %w[g kg ml l piece].freeze
  PACKAGE_FIELDS = %i[package_name package_size package_size_unit].freeze
  BRAND_LENGTH = 120

  belongs_to :household
  belongs_to :ingredient

  normalizes :package_name, :package_size_unit, with: ->(code) { code.is_a?(String) ? code.strip.downcase.presence : code }
  normalizes_optional_text :brand

  # Only a package answer has package fields; any others sent or left over from
  # a previous answer are stored as null.
  before_validation :clear_package_fields, unless: -> { buy_by == "package" }

  validates :buy_by, inclusion: { in: BUY_BY }, allow_nil: true
  validates(*PACKAGE_FIELDS, presence: true, if: -> { buy_by == "package" })
  validates :package_name, inclusion: { in: PACKAGE_NAMES }, allow_nil: true
  validates :package_size_unit, inclusion: { in: PACKAGE_SIZE_UNITS }, allow_nil: true
  validates :package_size, :grams_per_cup, :grams_per_piece,
    numericality: { greater_than: 0, less_than_or_equal_to: Quantity::MAXIMUM }, allow_nil: true
  validates :brand, length: { maximum: BRAND_LENGTH }, allow_nil: true
  validates :omit_from_shopping_list, inclusion: { in: [true, false] }
  validate :ingredient_visible_to_household

  private

  def clear_package_fields
    PACKAGE_FIELDS.each { |field| self[field] = nil }
  end

  def ingredient_visible_to_household
    return unless ingredient

    errors.add(:ingredient, :invalid) unless ingredient.listed? || ingredient.household_id == household_id
  end
end
