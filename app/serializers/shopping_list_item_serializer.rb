# One item of the stored shopping list: its line fields, whether the menu
# still needs it, and its check.
class ShoppingListItemSerializer < ApplicationResource
  extend ShoppingLineFields

  attributes :id
  line_attributes
  attributes :in_menu
  typelize "string | null"
  attribute(:checked_at) { |item| item.checked_at&.utc }
  typelize "string | null"
  attribute(:checked_quantity) { |item| Quantity.decimal_text(item.checked_quantity) }
  typelize checked_unit: CodeTypes.nullable(CodeTypes::SHOPPING_UNIT)
  attributes :checked_unit
end
