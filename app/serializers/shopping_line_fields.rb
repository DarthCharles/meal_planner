# The calculator line fields, with amounts as decimal strings. Calculator
# lines are hashes and stored items are ShoppingListItem records with the same
# fields; both answer `[]` with a field name.
module ShoppingLineFields
  def line_attributes
    attributes :ingredient_id, :name, :shopping_category
    attribute(:quantity) { |line| Quantity.decimal_text(line[:quantity]) }
    attributes :unit, :package_name
    attribute(:needed_quantity) { |line| Quantity.decimal_text(line[:needed_quantity]) }
    attributes :needed_unit, :leftovers, :status, :missing_equivalence, :meal_ids
  end
end
