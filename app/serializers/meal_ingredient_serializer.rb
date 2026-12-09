# One recipe row of a meal. `package_name` is the ingredient's when the row
# is in packages, otherwise null.
class MealIngredientSerializer < ApplicationResource
  attributes :id, :ingredient_id
  attribute(:name) { |row| row.ingredient.name }
  attribute(:quantity) { |row| Quantity.format(row.quantity) }
  attributes :unit
  attribute(:package_name) { |row| row.unit == "package" ? row.ingredient.package_name : nil }
  attributes :note, :position
end
