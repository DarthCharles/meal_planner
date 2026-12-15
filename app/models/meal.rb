class Meal < ApplicationRecord
  belongs_to :household

  include NormalizedName

  NAME_LENGTH = 120
  URL_LENGTH = 2048
  SERVINGS = 1..100
  TAGS = %i[meal_meal_types meal_preferred_weekdays].freeze
  RECIPE_DETAILS = [*TAGS, { meal_ingredients: :ingredient }].freeze

  # Rows, types, and preferred weekdays are deleted by the database with the meal.
  has_many :meal_meal_types
  has_many :meal_preferred_weekdays
  has_many :meal_ingredients, -> { order(:position) }, inverse_of: :meal
  has_many :ingredients, through: :meal_ingredients
  has_many :menu_slots

  scope :active, -> { where(archived_at: nil) }
  scope :archived, -> { where.not(archived_at: nil) }
  scope :tagged, ->(meal_type) { where(id: MealMealType.where(meal_type: meal_type).select(:meal_id)) }
  # What MealSerializer reads.
  scope :with_recipe, -> { preload(*RECIPE_DETAILS) }
  # What planning and slot edits read: meal types and preferred weekdays.
  scope :with_tags, -> { preload(*TAGS) }

  normalizes_optional_text :instructions, :recipe_url

  validates :name, length: { maximum: NAME_LENGTH }
  validates :servings, numericality: { only_integer: true, in: SERVINGS }
  validates :recipe_url, length: { maximum: URL_LENGTH }, allow_nil: true
  validate :recipe_url_is_http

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

  # Archived meals leave the library, generation, and replacements; menus keep them.
  def archive!
    update!(archived_at: Time.current) unless archived?
  end

  private

  def recipe_url_is_http
    return if recipe_url.nil?

    uri = URI.parse(recipe_url)
    errors.add(:recipe_url, :invalid) unless uri.is_a?(URI::HTTP) && uri.host.present?
  rescue URI::InvalidURIError
    errors.add(:recipe_url, :invalid)
  end

  # Names are unique among active meals; an archived meal may share one.
  def name_rivals = archived? ? Meal.none : super.active
end
