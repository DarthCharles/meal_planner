# A food that recipes measure. A listed ingredient is shared by every household
# and comes from the food list, with names in both languages and its weights and
# calories. An addition belongs to one household, which gives it a single name.
class Ingredient < ApplicationRecord
  belongs_to :household, optional: true

  has_many :meal_ingredients, dependent: :restrict_with_exception

  normalizes :name_es, :name_en, with: ->(name) { IngredientName.clean(name) }
  before_validation do
    self.normalized_name_es = IngredientName.normalize(name_es)
    self.normalized_name_en = IngredientName.normalize(name_en)
  end

  # The database keeps listed codes and names unique.
  validates :code, :name_es, :name_en, presence: true, if: :listed?
  validates :name, presence: true, length: { maximum: NormalizedName::MAXIMUM_LENGTH }, unless: :listed?
  validate :name_has_letters, unless: :listed?
  # Checked only on a change: an addition may already share a listed name.
  validate :name_untaken, unless: :listed?, if: :will_save_change_to_normalized_name_es?
  validates :shopping_category, inclusion: { in: ShoppingCategory::CODES }
  validates :grams_per_cup, :grams_per_piece,
    numericality: { greater_than: 0, less_than_or_equal_to: Quantity::MAXIMUM }, allow_nil: true
  validates :kcal_per_100g,
    numericality: { greater_than_or_equal_to: 0, less_than_or_equal_to: Quantity::MAXIMUM }, allow_nil: true

  scope :listed, -> { where(household_id: nil) }
  scope :visible_to, ->(household) { where(household_id: [nil, household.id]) }
  # Server order; clients sort by the language they show.
  scope :by_name, -> { order(:normalized_name_en, :id) }

  def listed? = household_id.nil?

  # An addition's one name, stored in both languages.
  def name = name_es

  def name=(value)
    self.name_es = self.name_en = value
  end

  private

  # A name of combining marks alone folds to nothing.
  def name_has_letters
    errors.add(:name, :blank) if name.present? && normalized_name_es.blank?
  end

  # A listed name in either language, or another addition of the household. A
  # listed ingredient is reported before an addition.
  def name_untaken
    return if normalized_name_es.blank?

    others = Ingredient.visible_to(household).where.not(id: id)
    taken_by = others.where(normalized_name_es: normalized_name_es)
      .or(others.where(normalized_name_en: normalized_name_es))
      .order(Arel.sql("household_id IS NOT NULL"), :id).pick(:id)
    errors.add(:name, :taken, ingredient_id: taken_by) if taken_by
  end
end
