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

  def as_json(_options = nil)
    {
      id: id,
      ingredient_id: ingredient_id,
      name: name,
      shopping_category: shopping_category,
      quantity: Quantity.decimal_text(quantity),
      unit: unit,
      package_name: package_name,
      needed_quantity: Quantity.decimal_text(needed_quantity),
      needed_unit: needed_unit,
      leftovers: leftovers,
      status: status,
      missing_equivalence: missing_equivalence,
      meal_ids: meal_ids,
      in_menu: in_menu,
      checked_at: checked_at&.utc,
      checked_quantity: Quantity.decimal_text(checked_quantity),
      checked_unit: checked_unit
    }
  end
end
