# One item of the stored shopping list: its line fields, whether the menu
# still needs it, and its check.
class ShoppingListItemSerializer < ApplicationResource
  extend ShoppingLineFields

  def self.call(item, household:)
    new(item, params: household_params(item: item, household: household)).serializable_hash
  end

  def self.household_params(item:, household:)
    { meal_ids: household.meals.where(id: item.meal_ids).pluck(:id).to_set }
  end

  attributes :id
  line_attributes
  typelize "string[]"
  attribute(:meal_ids) { |item| item.meal_ids.select { |id| params.fetch(:meal_ids).include?(id) } }
  attributes :in_menu
  typelize "string | null"
  attribute(:checked_at) { |item| item.checked_at&.utc }
  typelize "string | null"
  attribute(:checked_quantity) { |item| Quantity.decimal_text(item.checked_quantity) }
  typelize checked_unit: CodeTypes.nullable(CodeTypes::SHOPPING_UNIT)
  attributes :checked_unit
end
