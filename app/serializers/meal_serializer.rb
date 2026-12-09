# A meal with its tags, preferred days, and recipe rows in position order.
# Expects Meal.with_recipe preloaded.
class MealSerializer < ApplicationResource
  attributes :id, :name, :instructions, :servings, :recipe_url
  typelize meal_types: CodeTypes.list(CodeTypes::MEAL_TYPE), preferred_days: CodeTypes.list(CodeTypes::WEEKDAY)
  attributes :meal_types, :preferred_days
  typelize "string | null"
  attribute(:archived_at) { |meal| meal.archived_at&.utc }
  many :ingredients, resource: MealIngredientSerializer, source: proc { meal_ingredients }
end
