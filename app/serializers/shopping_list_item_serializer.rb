# One item of the stored shopping list: its line fields, whether the menu
# still needs it, and its check.
class ShoppingListItemSerializer < ApplicationResource
  extend ShoppingLineFields

  attributes :id
  line_attributes
  attributes :in_menu
  attribute(:checked_at) { |item| item.checked_at&.utc }
  attribute(:checked_quantity) { |item| Quantity.decimal_text(item.checked_quantity) }
  attributes :checked_unit
end
