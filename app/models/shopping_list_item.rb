class ShoppingListItem < ApplicationRecord
  PURCHASE_FIELDS = %i[ingredient_id name shopping_category quantity unit presentation].freeze

  belongs_to :shopping_list, inverse_of: :items

  validates :ingredient_id, :name, presence: true
  validates :shopping_category, inclusion: { in: ShoppingCategory::CODES }
  validate :quantity_and_unit_pair

  private

  def quantity_and_unit_pair
    errors.add(:unit, :invalid) unless quantity.nil? == unit.nil?
  end
end
