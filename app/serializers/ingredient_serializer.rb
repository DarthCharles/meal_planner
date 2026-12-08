# A catalog ingredient with its buying fields and the meals that use it, by
# name. Expects Ingredient.with_meals preloaded.
class IngredientSerializer
  def self.call(ingredient)
    {
      id: ingredient.id,
      name: ingredient.name,
      shopping_category: ingredient.shopping_category,
      buy_by: ingredient.buy_by,
      package_name: ingredient.package_name,
      package_size: Quantity.decimal_text(ingredient.package_size),
      package_size_unit: ingredient.package_size_unit,
      grams_per_piece: Quantity.decimal_text(ingredient.grams_per_piece),
      grams_per_ml: Quantity.decimal_text(ingredient.grams_per_ml),
      omit_from_shopping_list: ingredient.omit_from_shopping_list,
      meals: ingredient.meals.sort_by { |meal| [meal.normalized_name, meal.id] }.map { |meal| { id: meal.id, name: meal.name } }
    }
  end
end
