class Ingredient < ApplicationRecord
  BUY_BY = %w[piece weight volume package].freeze
  PACKAGE_NAMES = %w[jar can bag bottle box package].freeze
  PACKAGE_SIZE_UNITS = %w[g ml piece].freeze
  BUY_BY_OF_DIMENSION = { "mass" => "weight", "volume" => "volume", "count" => "piece", "package" => "package" }.freeze
  BUYING_FIELDS = %i[buy_by package_name package_size package_size_unit grams_per_piece grams_per_ml
    omit_from_shopping_list].freeze

  has_many :meal_ingredients, dependent: :restrict_with_exception
  has_many :meals, -> { distinct }, through: :meal_ingredients

  normalizes :name, with: ->(name) { IngredientName.clean(name) }
  normalizes :package_name, :package_size_unit, with: ->(code) { code.is_a?(String) ? code.strip.downcase.presence : code }
  before_validation { self.normalized_name = IngredientName.normalize(name) }

  validates :name, presence: true
  validate :name_unique
  validates :shopping_category, inclusion: { in: ShoppingCategory::CODES }
  validates :buy_by, inclusion: { in: BUY_BY }
  validates :package_name, inclusion: { in: PACKAGE_NAMES }, allow_nil: true
  validates :package_name, presence: true, if: -> { buy_by == "package" }
  validates :package_size_unit, inclusion: { in: PACKAGE_SIZE_UNITS }, allow_nil: true
  validates :package_size, :grams_per_piece, :grams_per_ml,
    numericality: { greater_than: 0, less_than_or_equal_to: Quantity::MAXIMUM }, allow_nil: true
  validate :package_size_pair
  validates :omit_from_shopping_list, inclusion: { in: [true, false] }

  scope :by_name, -> { order(:normalized_name, :id) }

  # The buy_by a new ingredient takes from the unit of its first recipe row.
  def self.buy_by_for_unit(code) = BUY_BY_OF_DIMENSION.fetch(Unit.fetch(code).dimension)

  def catalog_json
    {
      id: id,
      name: name,
      shopping_category: shopping_category,
      buy_by: buy_by,
      package_name: package_name,
      package_size: Quantity.decimal_text(package_size),
      package_size_unit: package_size_unit,
      grams_per_piece: Quantity.decimal_text(grams_per_piece),
      grams_per_ml: Quantity.decimal_text(grams_per_ml),
      omit_from_shopping_list: omit_from_shopping_list,
      meals: meals.sort_by { |meal| [meal.normalized_name, meal.id] }.map { |meal| { id: meal.id, name: meal.name } }
    }
  end

  private

  def name_unique
    return if normalized_name.blank?

    others = Ingredient.where(normalized_name: normalized_name)
    others = others.where.not(id: id) if persisted?
    taken_by = others.pick(:id)
    errors.add(:name, :taken, ingredient_id: taken_by) if taken_by
  end

  def package_size_pair
    return if package_size.nil? == package_size_unit.nil?

    errors.add(package_size.nil? ? :package_size : :package_size_unit, :blank)
  end
end
