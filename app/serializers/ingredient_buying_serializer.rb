# How the household buys an ingredient, from a HouseholdIngredient; every field
# is empty until it saves an answer.
class IngredientBuyingSerializer < ApplicationResource
  typelize_from HouseholdIngredient

  typelize buy_by: CodeTypes.nullable(CodeTypes::BUY_BY), package_name: CodeTypes.nullable(CodeTypes::PACKAGE_NAME),
    package_size_unit: CodeTypes.nullable(CodeTypes::PACKAGE_SIZE_UNIT)
  attributes :buy_by, :package_name
  typelize "string | null"
  attribute(:package_size) { |answer| Quantity.decimal_text(answer.package_size) }
  attributes :package_size_unit, :brand
  typelize "string | null"
  attribute(:grams_per_cup) { |answer| Quantity.decimal_text(answer.grams_per_cup) }
  typelize "string | null"
  attribute(:grams_per_piece) { |answer| Quantity.decimal_text(answer.grams_per_piece) }
  attributes :omit_from_shopping_list
end
