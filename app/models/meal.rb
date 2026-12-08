class Meal < ApplicationRecord
  NAME_LENGTH = 120
  URL_LENGTH = 2048
  SERVINGS = 1..100
  RECIPE_DETAILS = [:meal_meal_types, :meal_preferred_weekdays, { meal_ingredients: :ingredient }].freeze

  # Rows, types, and preferred weekdays are deleted by the database with the meal.
  has_many :meal_meal_types
  has_many :meal_preferred_weekdays
  has_many :meal_ingredients, -> { order(:position) }, inverse_of: :meal
  has_many :ingredients, through: :meal_ingredients
  has_many :menu_slots

  scope :active, -> { where(archived_at: nil) }
  scope :archived, -> { where.not(archived_at: nil) }
  scope :tagged, ->(meal_type) { where(id: MealMealType.where(meal_type: meal_type).select(:meal_id)) }
  scope :by_name, -> { order(:normalized_name, :id) }

  normalizes :name, with: ->(name) { IngredientName.clean(name) }
  normalizes :instructions, :recipe_url, with: ->(text) { text.is_a?(String) ? text.strip.presence : text }
  before_validation { self.normalized_name = IngredientName.normalize(name) }

  validates :name, presence: true, length: { maximum: NAME_LENGTH }
  validates :servings, numericality: { only_integer: true, in: SERVINGS }
  validates :recipe_url, length: { maximum: URL_LENGTH }, allow_nil: true
  validate :recipe_url_is_http
  validate :name_unique_among_active

  def meal_types = MealType.sort(meal_meal_types.map(&:meal_type))

  def tagged?(meal_type) = meal_meal_types.any? { |row| row.meal_type == meal_type }

  # Weekday numbers, Monday first. None means any day.
  def preferred_weekdays = meal_preferred_weekdays.map(&:weekday).sort

  def preferred_days = preferred_weekdays.map { |weekday| Weekday.name_of(weekday) }

  def outside_preferred_days?(weekday)
    weekdays = preferred_weekdays
    weekdays.any? && !weekdays.include?(weekday)
  end

  def archived? = archived_at.present?

  # Archived meals leave the library, generation, and replacements; menus keep them (D5).
  def archive!
    update!(archived_at: Time.current) unless archived?
  end

  def as_json(_options = nil)
    {
      id: id,
      name: name,
      instructions: instructions,
      servings: servings,
      recipe_url: recipe_url,
      meal_types: meal_types,
      preferred_days: preferred_days,
      archived_at: archived_at&.utc,
      ingredients: meal_ingredients.map(&:as_json)
    }
  end

  private

  def recipe_url_is_http
    return if recipe_url.nil?

    uri = URI.parse(recipe_url)
    errors.add(:recipe_url, :invalid) unless uri.is_a?(URI::HTTP) && uri.host.present?
  rescue URI::InvalidURIError
    errors.add(:recipe_url, :invalid)
  end

  def name_unique_among_active
    return if archived? || normalized_name.blank?

    others = Meal.active.where(normalized_name: normalized_name)
    others = others.where.not(id: id) if persisted?
    taken_by = others.pick(:id)
    errors.add(:name, :taken, meal_id: taken_by) if taken_by
  end
end
