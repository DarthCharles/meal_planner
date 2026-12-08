class ShoppingListItem < ApplicationRecord
  STATUSES = %w[calculated approximate partial].freeze
  # The calculator line fields a stored item keeps (D9).
  LINE_FIELDS = %i[ingredient_id name shopping_category quantity unit package_name needed_quantity needed_unit
    leftovers status missing_equivalence meal_ids].freeze

  belongs_to :shopping_list, inverse_of: :items
  belongs_to :ingredient, optional: true

  validates :name, presence: true
  validates :shopping_category, inclusion: { in: ShoppingCategory::CODES }
  validates :status, inclusion: { in: STATUSES }

  def checked? = checked_at.present?
end
