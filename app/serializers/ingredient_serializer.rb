# A catalog ingredient with its buying fields and the meals that use it, by
# name. Expects Ingredient.with_meals preloaded.
class IngredientSerializer < ApplicationResource
  attributes :id, :name
  typelize shopping_category: CodeTypes::SHOPPING_CATEGORY, buy_by: CodeTypes::BUY_BY,
    package_name: CodeTypes.nullable(CodeTypes::PACKAGE_NAME)
  attributes :shopping_category, :buy_by, :package_name
  typelize "string | null"
  attribute(:package_size) { |ingredient| Quantity.decimal_text(ingredient.package_size) }
  typelize package_size_unit: CodeTypes.nullable(CodeTypes::PACKAGE_SIZE_UNIT)
  attributes :package_size_unit
  typelize "string | null"
  attribute(:grams_per_piece) { |ingredient| Quantity.decimal_text(ingredient.grams_per_piece) }
  typelize "string | null"
  attribute(:grams_per_ml) { |ingredient| Quantity.decimal_text(ingredient.grams_per_ml) }
  attributes :omit_from_shopping_list
  many :meals, resource: MealReferenceSerializer,
    source: proc { meals.sort_by { |meal| [meal.normalized_name, meal.id] } }
end
