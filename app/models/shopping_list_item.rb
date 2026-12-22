class ShoppingListItem < ApplicationRecord
  # The calculator line fields a stored item keeps.
  LINE_FIELDS = %i[ingredient_id quantity unit package_name brand approximate meal_ids].freeze

  belongs_to :shopping_list, inverse_of: :items
  belongs_to :ingredient

  validates :quantity, presence: true
  validates :unit, inclusion: { in: Unit::CODES }
  validates :approximate, inclusion: { in: [true, false] }

  def checked? = checked_at.present?
end
