# One recipe row of a meal. `package_name` is from the household's buying
# answer when the row is in packages, otherwise null. Expects the meal's
# household and its answers preloaded, as Meal.with_recipe does.
class MealIngredientSerializer < ApplicationResource
  attributes :id, :ingredient_id
  typelize :string
  attribute(:name_es) { |row| row.ingredient.name_es }
  typelize :string
  attribute(:name_en) { |row| row.ingredient.name_en }
  typelize :string
  attribute(:quantity) { |row| Quantity.format(row.quantity) }
  typelize unit: CodeTypes::UNIT
  attributes :unit
  typelize package_name: CodeTypes.nullable(CodeTypes::PACKAGE_NAME)
  attribute(:package_name) { |row| row.unit == "package" ? row.meal.household.buying_for(row.ingredient).package_name : nil }
  attributes :note, :position
end
