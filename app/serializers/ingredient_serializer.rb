# A catalog ingredient with its buying fields and the meals that use it, by
# name. Expects Ingredient.with_meals preloaded.
class IngredientSerializer < ApplicationResource
  attributes :id, :name, :shopping_category, :buy_by, :package_name
  attribute(:package_size) { |ingredient| Quantity.decimal_text(ingredient.package_size) }
  attributes :package_size_unit
  attribute(:grams_per_piece) { |ingredient| Quantity.decimal_text(ingredient.grams_per_piece) }
  attribute(:grams_per_ml) { |ingredient| Quantity.decimal_text(ingredient.grams_per_ml) }
  attributes :omit_from_shopping_list
  many :meals, resource: MealReferenceSerializer,
    source: proc { meals.sort_by { |meal| [meal.normalized_name, meal.id] } }
end
