# A meal with its tags, preferred days, and recipe rows in position order.
# Expects Meal.with_recipe preloaded.
class MealSerializer < ApplicationResource
  attributes :id, :name, :instructions, :servings, :recipe_url, :meal_types, :preferred_days
  attribute(:archived_at) { |meal| meal.archived_at&.utc }
  many :ingredients, resource: MealIngredientSerializer, source: proc { meal_ingredients }
end
