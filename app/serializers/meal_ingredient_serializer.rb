# One recipe row of a meal. `package_name` is the ingredient's when the row
# is in packages, otherwise null.
class MealIngredientSerializer < ApplicationResource
  attributes :id, :ingredient_id
  typelize :string
  attribute(:name) { |row| row.ingredient.name }
  typelize :string
  attribute(:quantity) { |row| Quantity.format(row.quantity) }
  typelize unit: CodeTypes::UNIT
  attributes :unit
  typelize package_name: CodeTypes.nullable(CodeTypes::PACKAGE_NAME)
  attribute(:package_name) { |row| row.unit == "package" ? row.ingredient.package_name : nil }
  attributes :note, :position
end
