# One line of the shopping list preview, from ShoppingListCalculator#lines.
class ShoppingLineSerializer < ApplicationResource
  extend ShoppingLineFields

  line_attributes
  typelize meal_ids: "string[]"
  attributes :meal_ids
end
