# A display name with spaces cleaned and its `normalized_name`, folded by
# IngredientName.normalize, unique among `name_rivals`. A taken name reports
# the record that holds it, as `{error: :taken, meal_id:}` or `ingredient_id:`.
# `by_name` sorts by the folded name, so accents and case do not change order.
module NormalizedName
  extend ActiveSupport::Concern

  MAXIMUM_LENGTH = 120

  included do
    normalizes :name, with: ->(name) { IngredientName.clean(name) }
    before_validation { self.normalized_name = IngredientName.normalize(name) }

    validates :name, presence: true, length: { maximum: MAXIMUM_LENGTH }
    validate :name_has_letters
    validate :name_unique

    scope :by_name, -> { order(:normalized_name, :id) }
  end

  private

  # The records whose names this one must differ from. Override to narrow it.
  def name_rivals = self.class.where(household_id: household_id)

  # A name of combining marks alone folds to nothing.
  def name_has_letters
    errors.add(:name, :blank) if name.present? && normalized_name.blank?
  end

  def name_unique
    return if normalized_name.blank?

    others = name_rivals.where(normalized_name: normalized_name)
    others = others.where.not(id: id) if persisted?
    taken_by = others.pick(:id)
    errors.add(:name, :taken, "#{self.class.model_name.singular}_id": taken_by) if taken_by
  end
end
