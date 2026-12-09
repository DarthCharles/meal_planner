# A meal with its tags, preferred days, and recipe rows in position order.
# Expects Meal.with_recipe preloaded.
class MealSerializer
  def self.call(meal)
    {
      id: meal.id,
      name: meal.name,
      instructions: meal.instructions,
      servings: meal.servings,
      recipe_url: meal.recipe_url,
      meal_types: meal.meal_types,
      preferred_days: meal.preferred_days,
      archived_at: meal.archived_at&.utc,
      ingredients: meal.meal_ingredients.map { |row| row(row) }
    }
  end

  # A meal named by another resource.
  def self.reference(meal) = { id: meal.id, name: meal.name }

  def self.row(row)
    {
      id: row.id,
      ingredient_id: row.ingredient_id,
      name: row.ingredient.name,
      quantity: Quantity.format(row.quantity),
      unit: row.unit,
      package_name: row.unit == "package" ? row.ingredient.package_name : nil,
      note: row.note,
      position: row.position
    }
  end
end
